// Import Mongoose.
// Mongoose helps our Node.js backend communicate with MongoDB.
// We use it to create schemas and models and perform database operations.
import mongoose from "mongoose";

// Create a schema that defines how trusted-device records
// should be structured and stored in the MongoDB database.
const trustedDeviceSchema = new mongoose.Schema(
    {
        // Store the user who owns this trusted device.
        // This connects the trusted-device record to a User document.
        user: {
            // ObjectId is MongoDB's unique identifier data type.
            // We store the ID of the user who trusted this device.
            type: mongoose.Schema.Types.ObjectId,

            // Tell Mongoose that this ID refers to the User model.
            // This allows us to retrieve the related user using populate().
            ref: "User",

            // Every trusted-device record must belong to a user.
            required: true,

            // Create an index on the user field.
            // This helps MongoDB find all trusted devices belonging to a user.
            index: true,
        },

        // Store a hashed version of the trusted-device token.
        // Never store the original trusted-device token in MongoDB.
        tokenHash: {
            // The token hash is stored as text.
            type: String,

            // Every trusted-device record must have a token hash.
            required: true,

            // Every token hash must be unique.
            // This prevents two device records from having the same hash.
            unique: true,
        },

        // Store a friendly name that helps identify the device.
        // Example: "Chrome on Windows" or "Safari on iPhone".
        deviceName: {
            // Device names are stored as text.
            type: String,

            // Use this value if no device name is provided.
            default: "Unknown device",
        },

        // Store browser and device information received from the request.
        // This information can help us display which browser was used.
        userAgent: {
            // User-agent information is stored as text.
            type: String,

            // Use an empty string if no user-agent information is provided.
            default: "",
        },

        // Store the date and time when this trusted device expires.
        expiresAt: {
            // Expiration information is stored as a JavaScript Date.
            type: Date,

            // Every trusted-device record must have an expiration date.
            required: true,
        },

        // Store the last date and time when this trusted device was used.
        lastUsedAt: {
            // Last-used information is stored as a Date.
            type: Date,

            // Automatically use the current date and time
            // when a new trusted-device record is created.
            default: Date.now,
        },
    },

    {
        // Automatically create and maintain two date fields:
        // createdAt = when the trusted-device record was created.
        // updatedAt = when the trusted-device record was last updated.
        timestamps: true,
    }
);

// Create a TTL (Time To Live) index on the expiresAt field.
// MongoDB automatically deletes trusted-device records
// after their expiration date.
trustedDeviceSchema.index(
    // Use expiresAt as the field that determines expiration.
    { expiresAt: 1 },

    // A value of 0 means MongoDB uses the actual expiresAt date
    // to determine when the document becomes eligible for deletion.
    { expireAfterSeconds: 0 }
);

// Create the TrustedDevice model using the schema defined above.
// Other backend files can use this model to create, find,
// update and delete trusted-device records.
const TrustedDevice = mongoose.model(
    // Name of the Mongoose model.
    "TrustedDevice",

    // Schema that defines the model's structure and rules.
    trustedDeviceSchema
);

// Export the model so controllers and other backend files
// can import it and interact with trusted-device records.
export default TrustedDevice;