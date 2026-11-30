// Import the User model.
import User from "../models/userModel.js";

// Helper function to return safe user profile information.
// Sensitive fields such as password and authVersion are never returned.
function getSafeProfile(user) {
    return {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        image: user.image,
        role: user.role,
        address: user.address,
        isEmailVerified: user.isEmailVerified,
        isPhoneVerified: user.isPhoneVerified,
        rating: user.rating,
        totalReviews: user.totalReviews,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
    };
}


// Get the profile of the currently logged-in user.
export async function getMyProfile(req, res) {
    try {

        // Find the user using the ID stored in the JWT.
        const user = await User.findById(req.user.id);

        // Check whether the user still exists.
        if (!user) {
            return res.status(404).json({
                message: "User not found",
            });
        }

        // Return the user's safe profile information.
        return res.status(200).json({
            message: "Profile retrieved successfully",
            user: getSafeProfile(user),
        });

    } catch (error) {

        // Log the error for backend debugging.
        console.error("Get profile error:", error.message);

        return res.status(500).json({
            message: "Unable to retrieve profile",
        });
    }
}


// Update the profile of the currently logged-in user.
export async function updateMyProfile(req, res) {
    try {

        // Find the logged-in user using the JWT user ID.
        const user = await User.findById(req.user.id);

        // Check whether the user still exists.
        if (!user) {
            return res.status(404).json({
                message: "User not found",
            });
        }

        // Extract only the fields that users are allowed to update.
        const {
            firstName,
            lastName,
            phone,
            address,
        } = req.body;


        // Update the first name if provided.
        if (firstName !== undefined) {

            // The first name must be a string.
            if (typeof firstName !== "string") {
                return res.status(400).json({
                    message: "First name must be a string",
                });
            }

            // Remove unnecessary spaces.
            const cleanedFirstName = firstName.trim();

            // First name cannot be empty.
            if (!cleanedFirstName) {
                return res.status(400).json({
                    message: "First name cannot be empty",
                });
            }

            // Limit the first name length.
            if (cleanedFirstName.length > 50) {
                return res.status(400).json({
                    message: "First name cannot exceed 50 characters",
                });
            }

            // Update the first name.
            user.firstName = cleanedFirstName;
        }


        // Update the last name if provided.
        if (lastName !== undefined) {

            // The last name must be a string.
            if (typeof lastName !== "string") {
                return res.status(400).json({
                    message: "Last name must be a string",
                });
            }

            // Remove unnecessary spaces.
            const cleanedLastName = lastName.trim();

            // Last name cannot be empty.
            if (!cleanedLastName) {
                return res.status(400).json({
                    message: "Last name cannot be empty",
                });
            }

            // Limit the last name length.
            if (cleanedLastName.length > 50) {
                return res.status(400).json({
                    message: "Last name cannot exceed 50 characters",
                });
            }

            // Update the last name.
            user.lastName = cleanedLastName;
        }


        // Update the phone number if provided.
        if (phone !== undefined) {

            // Phone number must be a string.
            if (typeof phone !== "string") {
                return res.status(400).json({
                    message: "Phone number must be a string",
                });
            }

            // Remove spaces from the phone number.
            const cleanedPhone = phone.trim();

            // Validate the phone number.
            if (!/^\d{10,15}$/.test(cleanedPhone)) {
                return res.status(400).json({
                    message: "Phone number must contain 10 to 15 digits",
                });
            }

            // Check whether another user already uses this phone number.
            const existingPhone = await User.findOne({
                phone: cleanedPhone,
                _id: { $ne: user._id },
            });

            if (existingPhone) {
                return res.status(409).json({
                    message: "This phone number is already registered",
                });
            }

            // Update the phone number.
            user.phone = cleanedPhone;
        }


        // Update the address if provided.
        if (address !== undefined) {

            // Address must be an object.
            if (
                typeof address !== "object" ||
                address === null ||
                Array.isArray(address)
            ) {
                return res.status(400).json({
                    message: "Address must be a valid object",
                });
            }

            // Only these address fields can be updated.
            const allowedAddressFields = [
                "street",
                "city",
                "state",
                "country",
                "postalCode",
            ];

            // Check for unexpected address fields.
            const submittedAddressFields = Object.keys(address);

            const invalidAddressFields =
                submittedAddressFields.filter(
                    field => !allowedAddressFields.includes(field)
                );

            if (invalidAddressFields.length > 0) {
                return res.status(400).json({
                    message: "Invalid address fields submitted",
                    invalidFields: invalidAddressFields,
                });
            }

            // Update only the permitted address fields.
            for (const field of allowedAddressFields) {

                // Update a field only if the user submitted it.
                if (address[field] !== undefined) {

                    // Address values must be strings.
                    if (typeof address[field] !== "string") {
                        return res.status(400).json({
                            message: `${field} must be a string`,
                        });
                    }

                    // Remove unnecessary spaces.
                    const cleanedValue = address[field].trim();

                    // Prevent excessively long address values.
                    if (cleanedValue.length > 100) {
                        return res.status(400).json({
                            message: `${field} cannot exceed 100 characters`,
                        });
                    }

                    // Update the specific address field.
                    user.address[field] = cleanedValue;
                }
            }
        }


        // Save the updated user information to MongoDB.
        await user.save();

        // Return the updated safe profile.
        return res.status(200).json({
            message: "Profile updated successfully",
            user: getSafeProfile(user),
        });

    } catch (error) {

        // Handle duplicate phone number database errors.
        if (error.code === 11000) {
            return res.status(409).json({
                message: "This phone number is already registered",
            });
        }

        // Log the error for debugging.
        console.error("Update profile error:", error.message);

        return res.status(500).json({
            message: "Unable to update profile",
        });
    }
}