// Import Mongoose.
// Mongoose helps our Node.js backend work with MongoDB.
// We use it to create schemas, models and perform database operations.
import mongoose from "mongoose";

// Create a schema that defines how email OTP records
// should be structured and stored in the MongoDB database.
const emailOTPSchema = new mongoose.Schema(
    {
        // Store the user who requested this OTP.
        // This connects the OTP record to a document in the User collection.
        user: {
            // ObjectId is MongoDB's unique ID type.
            // Each User document has its own ObjectId.
            type: mongoose.Schema.Types.ObjectId,

            // Tell Mongoose that this ObjectId refers to the User model.
            // This allows us to populate the user's information when needed.
            ref: "User",

            // Every OTP record must belong to a user.
            required: true,

            // Create a database index for this field.
            // This helps MongoDB find OTP records by user more efficiently.
            index: true,
        },

        // Store the email address to which the OTP was sent.
        email: {
            // Email addresses are stored as text.
            type: String,

            // An email address must be provided.
            required: true,

            // Automatically convert the email address to lowercase.
            // Example: USER@GMAIL.COM becomes user@gmail.com.
            lowercase: true,

            // Remove unnecessary spaces from the beginning and end.
            // Example: " user@gmail.com " becomes "user@gmail.com".
            trim: true,
        },

        // Store the reason why this OTP was generated.
        purpose: {
            // The purpose is stored as text.
            type: String,

            // Every OTP record must have a purpose.
            required: true,

            // Only allow these two purposes.
            // This prevents other unexpected purpose values from being stored.
            enum: ["email-verification", "login"],
        },

        // Store the hashed version of the OTP.
        // We should never store the original OTP directly in the database.
        otpHash: {
            // The hashed OTP is stored as text.
            type: String,

            // A hash must be provided when creating the OTP record.
            required: true,
        },

        // Store the date and time when this OTP expires.
        expiresAt: {
            // Expiry information is stored as a JavaScript Date.
            type: Date,

            // Every OTP must have an expiry date and time.
            required: true,
        },

        // Count how many incorrect OTP codes the user has entered.
        attempts: {
            // The number of attempts is stored as a number.
            type: Number,

            // Start the incorrect-attempt counter at zero.
            default: 0,
        },

        // Store the maximum number of incorrect attempts allowed.
        maxAttempts: {
            // The maximum attempt count is stored as a number.
            type: Number,

            // Allow five attempts by default.
            default: 5,
        },

        // Store the date and time when the OTP was last sent.
        lastSentAt: {
            // Store this information as a Date.
            type: Date,

            // Automatically use the current date and time
            // when a new OTP record is created.
            default: Date.now,
        },
    },

    {
        // Automatically create two date fields:
        // createdAt = when the OTP record was created.
        // updatedAt = when the OTP record was last updated.
        timestamps: true,
    }
);

// Create a TTL (Time To Live) index on expiresAt.
// MongoDB automatically removes documents after their expiry time.
// expireAfterSeconds: 0 means the expiresAt field itself
// determines when the document becomes eligible for deletion.
emailOTPSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

// Create a compound unique index using user and purpose.
// This means the same user cannot have two OTP records
// with the same purpose at the same time.
// For example, one email-verification OTP and one login OTP
// can exist for the same user, but not two login OTP records.
emailOTPSchema.index(
    { user: 1, purpose: 1 },
    { unique: true }
);

// Create the EmailOTP model using the schema above.
// We use this model in other backend files to create,
// find, update and delete OTP records in MongoDB.
const EmailOTP = mongoose.model("EmailOTP", emailOTPSchema);

// Export the model so other files can import and use it.
export default EmailOTP;