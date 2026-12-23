// Import Mongoose.
// Mongoose helps our Node.js backend communicate with MongoDB.
// We use it to create schemas and models for our MMTP database.
import mongoose from "mongoose";

// ============================================================
// USER SCHEMA
// ============================================================

// Create a schema for MMTP users.
//
// A schema is a blueprint that defines:
// - What information a user document can contain.
// - The data type of each field.
// - Which fields are required.
// - Default values.
// - Validation rules.
//
// We store the schema in the userSchema variable.
const userSchema = new mongoose.Schema(
    {
        // ====================================================
        // 1. EMAIL
        // ====================================================

        // Store the user's email address.
        email: {
            // The email address must be text.
            type: String,

            // Every user must provide an email address.
            required: true,

            // MongoDB creates a unique index for this field.
            // Two users cannot have the same email address.
            unique: true,

            // Automatically convert the email address to lowercase.
            // Example: TEST@GMAIL.COM becomes test@gmail.com.
            lowercase: true,

            // Remove unnecessary spaces from the beginning and end.
            trim: true,
        },

        // ====================================================
        // 2. FIRST NAME
        // ====================================================

        // Store the user's first name.
        firstName: {
            // The first name is text.
            type: String,

            // The user must provide a first name.
            required: true,

            // Remove unnecessary spaces around the name.
            trim: true,
        },

        // ====================================================
        // 3. LAST NAME
        // ====================================================

        // Store the user's last name.
        lastName: {
            // The last name is text.
            type: String,

            // The user must provide a last name.
            required: true,

            // Remove unnecessary spaces around the name.
            trim: true,
        },

        // ====================================================
        // 4. PASSWORD
        // ====================================================

        // Store the user's hashed password.
        // The password must be hashed before saving it to MongoDB.
        password: {
            // Password hashes are stored as strings.
            type: String,

            // Every account must have a password.
            required: true,

            // The stored password string must contain
            // at least 8 characters.
            // The original password policy should also be checked
            // in the registration controller before hashing.
            minlength: 8,
        },

        // ====================================================
        // 5. PHONE NUMBER
        // ====================================================

        // Store the user's phone number.
        // String is used because phone numbers may contain
        // country codes, plus signs and leading zeros.
        phone: {
            type: String,

            // Use an empty string when no value is provided.
            default: "",

            // The phone field must be provided.
            required: true,

            // Every phone number must be unique.
            // Duplicate phone values are rejected by MongoDB.
            unique: true,
        },

        // ====================================================
        // 6. PROFILE IMAGE
        // ====================================================

        // Store the user's profile image URL or file path.
        image: {
            type: String,

            // Use this default image when the user
            // does not upload a profile picture.
            default: "/images/default-profile.png",

            // This field must contain a value.
            required: true,
        },

        // ====================================================
        // 7. USER ROLE
        // ====================================================

        // Identify what type of user is using MMTP.
        role: {
            // The role is stored as text.
            type: String,

            // Every user must have a role.
            required: true,

            // Only these three roles are allowed.
            // A role outside this list will fail Mongoose validation.
            enum: ["renter", "lender", "admin"],

            // Every new account starts as a renter.
            // Role changes must be controlled by trusted backend logic.
            default: "renter",
        },

        // ====================================================
        // 8. ADDRESS INFORMATION
        // ====================================================

        // Store the user's address as one nested object.
        address: {

            // House number or street name.
            street: {
                type: String,
                default: "",
            },

            // User's city.
            city: {
                type: String,
                default: "",
            },

            // State or province.
            state: {
                type: String,
                default: "",
            },

            // User's country.
            country: {
                type: String,
                default: "",
            },

            // Postal or ZIP code.
            postalCode: {
                type: String,
                default: "",
            },
        },

        // ====================================================
        // 9. EMAIL VERIFICATION
        // ====================================================

        // Track whether the user's email address is verified.
        isEmailVerified: {
            // This field stores true or false.
            type: Boolean,

            // New accounts start as unverified.
            default: false,
        },

        // ====================================================
        // 10. PHONE VERIFICATION
        // ====================================================

        // Track whether the user's phone number is verified.
        // This field is available for future phone verification.
        isPhoneVerified: {
            type: Boolean,

            // New accounts start as unverified.
            default: false,
        },

        // ====================================================
        // 11. VERIFICATION DOCUMENTS
        // ====================================================

        // Store URLs or paths of documents uploaded
        // for lender identity or account verification.
        verificationDocuments: {

            // An array of text values.
            // Each value can represent one uploaded document.
            type: [String],

            // Start with an empty list of documents.
            default: [],
        },

        // ====================================================
        // 12. USER RATING
        // ====================================================

        // Store the average rating received by the user.
        rating: {
            // Ratings are numeric values.
            type: Number,

            // A user with no reviews starts with zero.
            default: 0,

            // The rating cannot be lower than zero
            // through normal Mongoose validation.
            min: 0,

            // The rating cannot be higher than five
            // through normal Mongoose validation.
            max: 5,
        },

        // ====================================================
        // 13. TOTAL REVIEWS
        // ====================================================

        // Store the total number of reviews received.
        totalReviews: {
            type: Number,

            // A new user has no reviews.
            default: 0,
        },

        // ====================================================
        // 14. WALLET BALANCE
        // ====================================================

        // Store the user's current wallet balance.
        walletBalance: {
            // The balance is stored as a number.
            type: Number,

            // Every new wallet starts with zero.
            default: 0,
        },

        // ====================================================
        // 15. ACCOUNT BLOCKING
        // ====================================================

        // Identify whether an administrator has blocked the user.
        isBlocked: {
            // This field stores true or false.
            type: Boolean,

            // New accounts are not blocked.
            default: false,
        },

        // ====================================================
        // 16. REASON FOR BLOCKING
        // ====================================================

        // Store the reason an administrator blocked the account.
        reasonForBlocking: {
            type: String,

            // No blocking reason exists initially.
            default: "",
        },

        // ====================================================
        // 17. LAST LOGIN
        // ====================================================

        // Store the date and time of the user's last successful login.
        lastLogin: {
            // Mongoose Date type stores date and time information.
            type: Date,

            // Null means the user has not logged in yet.
            default: null,
        },

        // ====================================================
        // 18. AUTHENTICATION VERSION
        // ====================================================

        // Used by authentication middleware to invalidate
        // old JWT sessions after certain security changes.
        authVersion: {
            // The authentication version is numeric.
            type: Number,

            // Every new account starts with version zero.
            default: 0,
        },
    },

    // ========================================================
    // SCHEMA OPTIONS
    // ========================================================

    {
        // Automatically add createdAt and updatedAt fields.
        //
        // createdAt = When the user document was created.
        // updatedAt = When the user document was last updated.
        timestamps: true,
    }
);

// ============================================================
// CREATE USER MODEL
// ============================================================

// Create a Mongoose model named "User" using userSchema.
//
// The User model allows controllers to create, find,
// update and delete user documents in MongoDB.
//
// Mongoose normally uses the "users" collection for this model.
const User = mongoose.model("User", userSchema);

// ============================================================
// EXPORT USER MODEL
// ============================================================

// Export the User model so other backend files can import it.
//
// Example:
// import User from "../models/userModel.js";
//
// Controllers can then use User.findOne(), User.findById(),
// User.create() and other Mongoose database operations.
export default User;