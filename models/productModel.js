// Import Mongoose.
// Mongoose helps our Node.js backend communicate with MongoDB.
// We use it to define schemas and models and perform database operations.
import mongoose from "mongoose";


// ======================================================
// PRODUCT MODERATION HISTORY SCHEMA
// ======================================================

// This schema defines how we store the history of actions
// performed on a product by an admin or another authorised actor.
//
// For example:
// - An admin approves a product.
// - An admin rejects a product.
// - An admin suspends a product.
// - An admin reviews a lender's proposed product changes.
const moderationHistorySchema = new mongoose.Schema(
    {
        // Store the type of action that was performed.
        // Example: "approved", "rejected" or "suspended".
        action: {
            // The action is stored as text.
            type: String,

            // Every history entry must have an action.
            required: true,
        },

        // Store the ID of the user who performed the action.
        // Usually, this will be the admin who reviewed the product.
        actor: {
            // Store the user's MongoDB ObjectId.
            type: mongoose.Schema.Types.ObjectId,

            // Connect this ID to the User model.
            ref: "User",

            // Every history entry must identify who performed the action.
            required: true,
        },

        // Store an additional note explaining the moderation action.
        note: {
            // Notes are stored as text.
            type: String,

            // Use an empty string if no note is provided.
            default: "",

            // Do not allow a note longer than 2,000 characters.
            maxlength: 2000,
        },

        // Store the reason why a product was rejected, if applicable.
        rejectionReason: {
            // The rejection reason is stored as text.
            type: String,

            // Use an empty string when no rejection reason is provided.
            default: "",

            // Limit the rejection reason to 2,000 characters.
            maxlength: 2000,
        },

        // Store the product fields that were proposed or changed.
        // This helps us keep a record of what was changed for auditing.
        changes: {
            // Mixed allows different types of data to be stored.
            // For example, an object containing changed product fields.
            type: mongoose.Schema.Types.Mixed,

            // Use null when there are no changes to record.
            default: null,
        },

        // Store the product status before the moderation action.
        // Example: "pending".
        fromStatus: {
            // Store the status as text.
            type: String,

            // Use null if there is no previous status to record.
            default: null,
        },

        // Store the product status after the moderation action.
        // Example: "approved".
        toStatus: {
            // Store the status as text.
            type: String,

            // Use null if there is no new status to record.
            default: null,
        },

        // Store when the moderation action happened.
        at: {
            // Store the date and time.
            type: Date,

            // Automatically use the current date and time
            // when this history entry is created.
            default: Date.now,
        },
    },
    {
        // Do not automatically create an _id for each history entry.
        // The history entries are stored inside the parent Product document,
        // so a separate MongoDB ID for each entry is not required here.
        _id: false,
    }
);


// ======================================================
// MAIN PRODUCT SCHEMA
// ======================================================

// Create the schema that defines the structure of MMTP products.
const productSchema = new mongoose.Schema(
    {
        // --------------------------------------------------
        // PRODUCT IDENTIFICATION
        // --------------------------------------------------

        // Store the unique public reference of the product.
        // Example: "MMTP-123456".
        // This is separate from MongoDB's automatically generated _id.
        productId: {
            // Store the product reference as text.
            type: String,

            // Every product must have a product ID.
            required: true,

            // Every product must have a different product ID.
            unique: true,

            // Remove unnecessary spaces from the beginning and end.
            trim: true,
        },

        // Store the product's title or name.
        title: {
            // The title is stored as text.
            type: String,

            // A product must have a title.
            required: true,

            // Remove unnecessary spaces from the beginning and end.
            trim: true,

            // Limit the title to 150 characters.
            maxlength: 150,
        },

        // Store a detailed description of the product.
        description: {
            // The description is stored as text.
            type: String,

            // A product must have a description.
            required: true,

            // Remove unnecessary spaces from the beginning and end.
            trim: true,

            // Limit the description to 5,000 characters.
            maxlength: 5000,
        },

        // Store alternative names or search terms for the product.
        // These can help users find a product using different words.
        // Example: ["DSLR", "Canon camera", "digital camera"].
        altNames: {
            // This field stores an array of strings.
            type: [String],

            // If no alternative names are provided, use an empty array.
            default: [],
        },

        // Store the product's category.
        // Example: "Electronics", "Vehicles" or "Furniture".
        category: {
            // The category is stored as text.
            type: String,

            // A category must be provided.
            required: true,

            // Remove unnecessary spaces.
            trim: true,

            // Limit the category name to 100 characters.
            maxlength: 100,

            // Use "Others" as the default category.
            default: "Others",
        },


        // --------------------------------------------------
        // PRODUCT RENTAL PRICES
        // --------------------------------------------------

        // Store the rental price for one day.
        pricePerDay: {
            // Store the daily rental price as a number.
            type: Number,

            // Every product must have a daily rental price.
            required: true,

            // The daily rental price cannot be negative.
            min: 0,
        },

        // Store the rental price for one hour.
        pricePerHour: {
            // Store the hourly rental price as a number.
            type: Number,

            // Use null if the product does not have an hourly price.
            default: null,

            // An hourly rental price cannot be negative.
            min: 0,
        },

        // Store the previous price, if one exists.
        // This can be used to display an old price alongside a new price.
        oldPrice: {
            // Store the old price as a number.
            type: Number,

            // Use null when there is no previous price.
            default: null,

            // The old price cannot be negative.
            min: 0,
        },

        // Store the refundable security deposit amount.
        // This is separate from the actual rental price.
        deposit: {
            // Store the deposit as a number.
            type: Number,

            // If no deposit is required, use zero.
            default: 0,

            // The deposit cannot be negative.
            min: 0,
        },


        // --------------------------------------------------
        // PRODUCT AVAILABILITY PERIOD
        // --------------------------------------------------

        // Store the date range during which the lender allows
        // the product to be available for rental.
        availability: {
            // The first date on which the product can be rented.
            startDate: {
                // Store the starting date as a Date.
                type: Date,

                // Use null if no starting date is specified.
                default: null,
            },

            // The final date on which the product can be rented.
            endDate: {
                // Store the ending date as a Date.
                type: Date,

                // Use null if no ending date is specified.
                default: null,
            },
        },


        // --------------------------------------------------
        // PRODUCT OWNER
        // --------------------------------------------------

        // Store the ID of the user who owns and lists this product.
        owner: {
            // Store the owner's MongoDB ObjectId.
            type: mongoose.Schema.Types.ObjectId,

            // Connect this ID to the User model.
            ref: "User",

            // Every product must have an owner.
            required: true,

            // Create an index to help find products by owner.
            index: true,
        },


        // --------------------------------------------------
        // INITIAL PRODUCT ADMIN REVIEW
        // --------------------------------------------------

        // Store the ID of the admin who reviewed the initial product.
        reviewedBy: {
            // Store the admin's MongoDB ObjectId.
            type: mongoose.Schema.Types.ObjectId,

            // Connect this ID to the User model.
            ref: "User",

            // Use null before an admin reviews the product.
            default: null,
        },

        // Store the date and time when the initial product was reviewed.
        reviewedAt: {
            // Store the review date as a Date.
            type: Date,

            // Use null if the product has not been reviewed.
            default: null,
        },


        // --------------------------------------------------
        // PRODUCT LOCATION
        // --------------------------------------------------

        // Store the location where the product is available.
        location: {
            // Store the city where the product is located.
            city: {
                // Store the city name as text.
                type: String,

                // A city must be provided.
                required: true,

                // Remove unnecessary spaces.
                trim: true,
            },

            // Store the district where the product is located.
            district: {
                // Store the district name as text.
                type: String,

                // Use an empty string if no district is provided.
                default: "",

                // Remove unnecessary spaces.
                trim: true,
            },

            // Store the country where the product is located.
            country: {
                // Store the country name as text.
                type: String,

                // Use Sri Lanka as the default country.
                default: "Sri Lanka",

                // Remove unnecessary spaces.
                trim: true,
            },
        },


        // --------------------------------------------------
        // PRODUCT IMAGES
        // --------------------------------------------------

        // Store the image paths or URLs belonging to this product.
        images: {
            // This field stores an array of strings.
            // Each string represents one product image.
            type: [String],

            // Use a default product image when no images are provided.
            default: ["/images/default-product.png"],
        },


        // --------------------------------------------------
        // PRODUCT AVAILABILITY SWITCH
        // --------------------------------------------------

        // Indicates whether the lender currently makes this product
        // available for rental.
        isAvailable: {
            // Store the value as true or false.
            type: Boolean,

            // Products are available by default.
            default: true,
        },


        // ==================================================
        // RENTAL BOOKING CONCURRENCY CONTROL
        // ==================================================

        // Store a revision number used by the booking system.
        // It can be incremented atomically during rental transactions.
        // This helps the backend coordinate simultaneous booking requests
        // for the same product.
        bookingRevision: {
            // Store the revision number.
            type: Number,

            // Start the revision number at zero.
            default: 0,

            // The revision number cannot be negative.
            min: 0,
        },


        // --------------------------------------------------
        // LENDER'S PROPOSED PRODUCT CHANGES
        // --------------------------------------------------

        // Store product changes proposed by the lender.
        // These changes can be reviewed before being applied
        // to the main product information.
        pendingChanges: {
            // Mixed allows different types of values or objects.
            type: mongoose.Schema.Types.Mixed,

            // Use null when there are no pending changes.
            default: null,
        },

        // Store the review status of the lender's proposed update.
        pendingUpdateStatus: {
            // Store the update status as text.
            type: String,

            // Only allow these values.
            enum: ["pending", "approved", "rejected", null],

            // No pending update exists by default.
            default: null,
        },

        // Store the reason why a proposed update was rejected.
        pendingUpdateRejectionReason: {
            // Store the rejection reason as text.
            type: String,

            // Use an empty string when no rejection reason exists.
            default: "",

            // Limit the reason to 2,000 characters.
            maxlength: 2000,
        },

        // Store the ID of the admin who reviewed the proposed update.
        pendingUpdateReviewedBy: {
            // Store the admin's MongoDB ObjectId.
            type: mongoose.Schema.Types.ObjectId,

            // Connect the ID to the User model.
            ref: "User",

            // Use null before an admin reviews the update.
            default: null,
        },

        // Store when the proposed update was reviewed by an admin.
        pendingUpdateReviewedAt: {
            // Store the review date and time.
            type: Date,

            // Use null before the review takes place.
            default: null,
        },


        // --------------------------------------------------
        // PRODUCT APPROVAL STATUS
        // --------------------------------------------------

        // Store the current moderation status of the product.
        approvalStatus: {
            // Store the status as text.
            type: String,

            // Only allow these four statuses.
            enum: [
                "pending",
                "approved",
                "rejected",
                "suspended",
            ],

            // New products start in the pending state.
            default: "pending",

            // Create an index to help search products by approval status.
            index: true,
        },


        // --------------------------------------------------
        // PRODUCT CONDITION
        // --------------------------------------------------

        // Store the physical condition of the product.
        condition: {
            // Store the condition as text.
            type: String,

            // Only allow these four condition values.
            enum: [
                "new",
                "like new",
                "good",
                "used",
            ],

            // Use "good" as the default condition.
            default: "good",
        },


        // --------------------------------------------------
        // PRODUCT REJECTION INFORMATION
        // --------------------------------------------------

        // Store the reason why the product was rejected.
        rejectionReason: {
            // Store the rejection reason as text.
            type: String,

            // Use an empty string when no rejection reason exists.
            default: "",

            // Limit the reason to 2,000 characters.
            maxlength: 2000,
        },


        // ==================================================
        // SOFT DELETION
        // ==================================================

        // Indicate whether the product has been soft-deleted.
        // A soft-deleted product remains in the database.
        isDeleted: {
            // Store the deletion status as true or false.
            type: Boolean,

            // Products are not deleted by default.
            default: false,

            // Create an index to help filter deleted and active products.
            index: true,
        },

        // Store the date and time when the product was soft-deleted.
        deletedAt: {
            // Store the deletion date as a Date.
            type: Date,

            // Use null when the product has not been deleted.
            default: null,
        },

        // Store the ID of the user who performed the deletion.
        deletedBy: {
            // Store the user's MongoDB ObjectId.
            type: mongoose.Schema.Types.ObjectId,

            // Connect the ID to the User model.
            ref: "User",

            // Use null when no deletion has taken place.
            default: null,
        },

        // Store the reason why the product was deleted.
        deletionReason: {
            // Store the reason as text.
            type: String,

            // Use an empty string when no reason is provided.
            default: "",

            // Limit the reason to 2,000 characters.
            maxlength: 2000,
        },


        // --------------------------------------------------
        // PRODUCT MODERATION HISTORY
        // --------------------------------------------------

        // Store an array of moderation history entries.
        // Each entry follows the moderationHistorySchema defined above.
        moderationHistory: {
            // Use the moderation history schema for every array item.
            type: [moderationHistorySchema],

            // Start with an empty history array.
            default: [],
        },
    },

    {
        // Automatically create and maintain:
        // createdAt = when the product document was created.
        // updatedAt = when the product document was last updated.
        timestamps: true,
    }
);


// ======================================================
// PRODUCT DATABASE INDEXES
// ======================================================

// Create a compound index using approvalStatus,
// isAvailable and isDeleted.
//
// This helps MongoDB filter products using these three fields.
// For example, the application may search for products
// that are approved, available and not deleted.
productSchema.index({
    approvalStatus: 1,
    isAvailable: 1,
    isDeleted: 1,
});


// Create a compound index using owner and createdAt.
//
// This helps MongoDB find a particular owner's products
// and sort them by creation date, newest first.
productSchema.index({
    owner: 1,
    createdAt: -1,
});


// Create a compound index using category and city.
//
// This helps MongoDB filter products by category and location.
// For example, finding cameras in Colombo.
productSchema.index({
    category: 1,
    "location.city": 1,
});


// Create a text index for product searching.
//
// MongoDB can use this index to search text in:
// - title
// - description
// - altNames
//
// This can help users find products using relevant search words.
productSchema.index({
    title: "text",
    description: "text",
    altNames: "text",
});


// ======================================================
// CREATE THE PRODUCT MODEL
// ======================================================

// Create the Product model using the product schema.
// Other backend files can use this model to create,
// find, update and delete product documents.
const Product = mongoose.model(
    // Name of the Mongoose model.
    "Product",

    // Schema containing all product fields and rules.
    productSchema
);


// Export the Product model so controllers and other files
// can import it and work with product records.
export default Product;