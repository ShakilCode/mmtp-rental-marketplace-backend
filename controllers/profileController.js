// ======================================================
// IMPORT USER MODEL
// ======================================================

// Import the User model.
// We use this model to find users in MongoDB and update their information.
import User from "../models/userModel.js";


// ======================================================
// HELPER FUNCTION: GET SAFE PROFILE
// ======================================================

// This function prepares the user information that is safe to send
// to the frontend.
//
// We do NOT return sensitive information such as:
// - password (hashed password)
// - authVersion
// - other private authentication information
//
// The function receives a Mongoose User document and returns
// a new JavaScript object containing only the permitted fields.
function getSafeProfile(user) {
    return {
        // MongoDB document ID.
        // We return it as "id" instead of exposing the field as "_id".
        id: user._id,

        // User's registered email address.
        email: user.email,

        // User's first name.
        firstName: user.firstName,

        // User's last name.
        lastName: user.lastName,

        // User's registered phone number.
        phone: user.phone,

        // URL or value used for the user's profile image.
        image: user.image,

        // Account role: renter, lender or admin.
        role: user.role,

        // User's address information.
        address: user.address,

        // Shows whether the user's email has been verified.
        isEmailVerified: user.isEmailVerified,

        // Shows whether the user's phone number has been verified.
        isPhoneVerified: user.isPhoneVerified,

        // User's rating, if available.
        rating: user.rating,

        // Number of reviews received by this user.
        totalReviews: user.totalReviews,

        // Date and time when the user account was created.
        createdAt: user.createdAt,

        // Date and time when the user information was last updated.
        updatedAt: user.updatedAt,
    };
}


// ======================================================
// GET MY PROFILE
// This function retrieves the currently logged-in user's profile.
// ======================================================

export async function getMyProfile(req, res) {
    try {

        // req.user is attached by our authentication middleware.
        // req.user.id contains the logged-in user's MongoDB ID.
        //
        // User.findById() searches MongoDB for a user with this ID.
        // await waits until MongoDB returns the result.
        const user = await User.findById(req.user.id);

        // Check whether the user still exists in MongoDB.
        // A valid JWT does not guarantee that the user still exists.
        if (!user) {

            // Stop this controller and return HTTP 404 (Not Found).
            return res.status(404).json({
                message: "User not found",
            });
        }

        // The user exists.
        // Return HTTP 200 (OK) and send only safe profile information.
        return res.status(200).json({
            message: "Profile retrieved successfully",

            // Pass the database user document through our helper function.
            // This prevents the complete User document from being returned.
            user: getSafeProfile(user),
        });

    } catch (error) {

        // Print the error message in the backend terminal.
        // This helps developers investigate unexpected problems.
        console.error("Get profile error:", error.message);

        // Return HTTP 500 (Internal Server Error).
        // Do not expose internal error details to the frontend.
        return res.status(500).json({
            message: "Unable to retrieve profile",
        });
    }
}


// ======================================================
// UPDATE MY PROFILE
// This function updates permitted information belonging to the
// currently logged-in user.
// ======================================================

export async function updateMyProfile(req, res) {
    try {

        // Find the logged-in user using the ID attached by JWT middleware.
        // We update this user's document, not a user ID supplied by the frontend.
        const user = await User.findById(req.user.id);

        // Check whether the user still exists in MongoDB.
        if (!user) {

            // Return HTTP 404 if the account cannot be found.
            return res.status(404).json({
                message: "User not found",
            });
        }

        // Extract only the fields that this controller allows the user
        // to update from the request body.
        //
        // The frontend may send these fields as JSON.
        // We do not accept fields such as role, password or isBlocked here.
        const {
            firstName,
            lastName,
            phone,
            address,
        } = req.body;


        // ======================================================
        // UPDATE FIRST NAME
        // ======================================================

        // undefined means the frontend did not submit this field.
        // If it was submitted, we validate it before updating.
        if (firstName !== undefined) {

            // The first name must be a JavaScript string.
            // Reject numbers, objects, arrays, booleans and other types.
            if (typeof firstName !== "string") {
                return res.status(400).json({
                    message: "First name must be a string",
                });
            }

            // trim() removes spaces from the beginning and end.
            // Example: "  Shakil  " becomes "Shakil".
            const cleanedFirstName = firstName.trim();

            // After removing spaces, the first name must not be empty.
            if (!cleanedFirstName) {
                return res.status(400).json({
                    message: "First name cannot be empty",
                });
            }

            // Do not allow first names longer than 50 characters.
            if (cleanedFirstName.length > 50) {
                return res.status(400).json({
                    message: "First name cannot exceed 50 characters",
                });
            }

            // All checks passed.
            // Update the firstName property on the Mongoose document.
            user.firstName = cleanedFirstName;
        }


        // ======================================================
        // UPDATE LAST NAME
        // ======================================================

        // Only validate and update the last name if it was submitted.
        if (lastName !== undefined) {

            // Last name must be a string.
            if (typeof lastName !== "string") {
                return res.status(400).json({
                    message: "Last name must be a string",
                });
            }

            // Remove unnecessary spaces from the beginning and end.
            const cleanedLastName = lastName.trim();

            // Reject an empty last name.
            if (!cleanedLastName) {
                return res.status(400).json({
                    message: "Last name cannot be empty",
                });
            }

            // Restrict the last name to a maximum of 50 characters.
            if (cleanedLastName.length > 50) {
                return res.status(400).json({
                    message: "Last name cannot exceed 50 characters",
                });
            }

            // Save the validated last name in the Mongoose document.
            user.lastName = cleanedLastName;
        }


        // ======================================================
        // UPDATE PHONE NUMBER
        // ======================================================

        // Only validate and update the phone number if it was submitted.
        if (phone !== undefined) {

            // Phone numbers must be strings.
            // We use strings because phone numbers are identifiers,
            // not numbers used for mathematical calculations.
            if (typeof phone !== "string") {
                return res.status(400).json({
                    message: "Phone number must be a string",
                });
            }

            // Remove spaces from the beginning and end.
            const cleanedPhone = phone.trim();

            // Validate the phone number using a regular expression.
            // ^ means the beginning of the string.
            // \d means a digit from 0 to 9.
            // {10,15} means between 10 and 15 digits.
            // $ means the end of the string.
            //
            // This rejects letters, spaces inside the number and symbols.
            if (!/^\d{10,15}$/.test(cleanedPhone)) {
                return res.status(400).json({
                    message: "Phone number must contain 10 to 15 digits",
                });
            }

            // Search for another user who already has this phone number.
            // _id: { $ne: user._id } means:
            // Find a matching phone number but exclude the current user.
            //
            // This allows a user to keep their own phone number
            // without treating it as a duplicate.
            const existingPhone = await User.findOne({
                phone: cleanedPhone,
                _id: { $ne: user._id },
            });

            // If another user already owns this phone number,
            // do not allow the update.
            if (existingPhone) {
                return res.status(409).json({
                    message: "This phone number is already registered",
                });
            }

            // The phone number passed validation and the duplicate check.
            // Update the user's phone number.
            user.phone = cleanedPhone;
        }


        // ======================================================
        // UPDATE ADDRESS
        // ======================================================

        // Only process the address if the frontend submitted it.
        if (address !== undefined) {

            // The address must be a normal JavaScript object.
            //
            // typeof address !== "object":
            // Reject values that are not objects.
            //
            // address === null:
            // Reject null because JavaScript reports typeof null as "object".
            //
            // Array.isArray(address):
            // Reject arrays because an address must be an object
            // with named properties, not a list of values.
            if (
                typeof address !== "object" ||
                address === null ||
                Array.isArray(address)
            ) {
                return res.status(400).json({
                    message: "Address must be a valid object",
                });
            }

            // These are the only address properties this controller accepts.
            // Any other property submitted by the frontend is rejected.
            const allowedAddressFields = [
                "street",
                "city",
                "state",
                "country",
                "postalCode",
            ];

            // Object.keys() returns an array containing the object's
            // own property names.
            //
            // Example:
            // { city: "Colombo", country: "Sri Lanka" }
            // becomes ["city", "country"].
            const submittedAddressFields = Object.keys(address);

            // filter() creates a new array containing only submitted fields
            // that are NOT included in the allowed fields list.
            //
            // These are properties the frontend is not permitted to update.
            const invalidAddressFields =
                submittedAddressFields.filter(
                    field => !allowedAddressFields.includes(field)
                );

            // If at least one invalid address property was submitted,
            // reject the request.
            if (invalidAddressFields.length > 0) {
                return res.status(400).json({
                    message: "Invalid address fields submitted",

                    // Tell the frontend which address properties were rejected.
                    invalidFields: invalidAddressFields,
                });
            }

            // Loop through each permitted address property.
            // This lets us validate and update each field separately.
            for (const field of allowedAddressFields) {

                // Only update a particular field if it was submitted.
                // Other existing address fields remain unchanged.
                if (address[field] !== undefined) {

                    // Every address value must be a string.
                    if (typeof address[field] !== "string") {
                        return res.status(400).json({
                            // Template literal inserts the field name.
                            // Example: "city must be a string".
                            message: `${field} must be a string`,
                        });
                    }

                    // Remove unnecessary spaces from the submitted value.
                    const cleanedValue = address[field].trim();

                    // Each address value can contain at most 100 characters.
                    if (cleanedValue.length > 100) {
                        return res.status(400).json({
                            // Example: "street cannot exceed 100 characters".
                            message: `${field} cannot exceed 100 characters`,
                        });
                    }

                    // Update only this specific address property.
                    // Other address properties are not overwritten.
                    user.address[field] = cleanedValue;
                }
            }
        }


        // ======================================================
        // SAVE UPDATED PROFILE
        // ======================================================

        // Save all changes made to the Mongoose user document.
        // This is where the validated changes are persisted in MongoDB.
        await user.save();

        // The save was successful.
        // Return HTTP 200 and send the updated safe profile.
        return res.status(200).json({
            message: "Profile updated successfully",

            // Do not return the entire database document.
            // Return only the fields allowed by getSafeProfile().
            user: getSafeProfile(user),
        });

    } catch (error) {

        // MongoDB duplicate-key error code.
        // 11000 can happen if a unique database index rejects a duplicate.
        //
        // This is an additional safeguard in case two requests try to use
        // the same phone number around the same time.
        if (error.code === 11000) {
            return res.status(409).json({
                message: "This phone number is already registered",
            });
        }

        // Log unexpected errors in the backend terminal.
        // error.message gives the readable error message.
        console.error("Update profile error:", error.message);

        // Return a general error to the frontend.
        // Do not expose database or server internals to the user.
        return res.status(500).json({
            message: "Unable to update profile",
        });
    }
}