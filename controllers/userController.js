// Import bcrypt.
// bcrypt is used to securely hash passwords and compare a submitted password
// with the password hash stored in MongoDB.
import bcrypt from "bcrypt";

// Import dotenv.
// dotenv reads variables from the .env file and makes them available
// through process.env.
import dotenv from "dotenv";

// Import Node.js crypto.
// We use it for timingSafeEqual(), which compares two values
// without leaking comparison timing information.
import crypto from "crypto";

// Import jsonwebtoken.
// This library creates and verifies JWT authentication tokens.
import jwt from "jsonwebtoken";


// Import the User model.
// This model allows us to create, find and update user records in MongoDB.
import User from "../models/userModel.js";

// Import the EmailOTP model.
// This model stores hashed OTP records for email verification and login.
import EmailOTP from "../models/emailOTPModel.js";

// Import the TrustedDevice model.
// This model stores trusted-device token hashes and their expiry information.
import TrustedDevice from "../models/trustedDeviceModel.js";


// Import the email transporter.
// This transporter is configured in our email.js file and is used to send emails.
import transporter from "../config/email.js";

// Import our password validation utility.
// It checks whether a password follows the password rules we created.
import { validatePassword } from "../utils/validatePassword.js";

// Import OTP and trusted-device utility functions.
// generateOTP() creates a six-digit OTP.
// hashOTP() hashes an OTP before it is stored.
// generateDeviceToken() creates a random trusted-device token.
// hashDeviceToken() hashes a trusted-device token before it is stored.
import {
    generateOTP,
    hashOTP,
    generateDeviceToken,
    hashDeviceToken,
} from "../utils/generateOTP.js";


// Load environment variables from the .env file.
// This makes values such as JWT_SECRET, PEPPER and GMAIL_USER available.
dotenv.config();


// Read the password pepper from environment variables.
// A pepper is an additional secret value added to a password before hashing.
// It must be kept secret and must not be exposed to the frontend.
const pepper = process.env.PEPPER;


// Define the name of the cookie used to identify a trusted device.
// The frontend/browser will store this cookie when the server sends it.
const DEVICE_COOKIE = "mmtp_trusted_device";


// Define how long an OTP remains valid.
// 10 minutes = 10 * 60 seconds * 1000 milliseconds.
const OTP_EXPIRY = 10 * 60 * 1000;


// Define the minimum waiting time before another OTP can be requested.
// 60 seconds = 60 * 1000 milliseconds.
const OTP_RESEND_COOLDOWN = 60 * 1000;


// Define the maximum number of incorrect OTP attempts.
// After this number of attempts, the OTP record is rejected and deleted.
const MAX_OTP_ATTEMPTS = 5;


// ------------------------------------------------------------
// HELPER FUNCTION 1: CREATE JWT
// ------------------------------------------------------------

// This function creates a JWT for a user after successful authentication.
// It receives the user document from MongoDB.
function createToken(user) {

    // jwt.sign() creates a signed JSON Web Token.
    return jwt.sign(

        // This object is the JWT payload.
        // These are the user details we want to place inside the token.
        {
            // Convert MongoDB's _id into a normal string.
            // The frontend/backend can use this value as the user's ID.
            id: user._id.toString(),

            // Include the user's email in the token.
            email: user.email,

            // Include the user's role, such as renter, lender or admin.
            role: user.role,

            // Include the authentication version.
            // This can help detect tokens created before an authVersion change.
            authVersion: user.authVersion,
        },

        // Use the secret JWT key from the environment variables.
        // The same secret must be used when verifying this token.
        process.env.JWT_SECRET,

        // JWT configuration options.
        {
            // The token will expire after 48 hours.
            expiresIn: "48h",
        }
    );
}


// ------------------------------------------------------------
// HELPER FUNCTION 2: RETURN SAFE USER INFORMATION
// ------------------------------------------------------------

// This function prepares user information that is safe to send to the frontend.
// It deliberately does not include the user's password or password hash.
function getSafeUser(user) {

    // Return a new object containing only the fields we want to expose.
    return {
        // Return the MongoDB user ID.
        id: user._id,

        // Return the user's email address.
        email: user.email,

        // Return the user's first name.
        firstName: user.firstName,

        // Return the user's last name.
        lastName: user.lastName,

        // Return the user's role.
        role: user.role,

        // Return the user's profile image.
        image: user.image,

        // Tell the frontend whether the email has been verified.
        isEmailVerified: user.isEmailVerified,
    };
}


// ------------------------------------------------------------
// HELPER FUNCTION 3: GENERATE, STORE AND SEND OTP EMAIL
// ------------------------------------------------------------

// This asynchronous function sends an OTP email.
// It receives the user document and the reason for sending the OTP.
// purpose can be "email-verification" or "login".
async function sendOTPEmail(user, purpose) {

    // Generate a new random six-digit OTP.
    // This is the original OTP that will be sent to the user's email.
    const otp = generateOTP();


    // Hash the original OTP.
    // We store the hash in MongoDB instead of storing the original OTP.
    const otpHash = hashOTP(otp);


    // Delete any previous OTP belonging to this user and this purpose.
    // This ensures that an older OTP cannot remain active alongside the new one.
    await EmailOTP.deleteOne({
        user: user._id,
        purpose,
    });


    // Create a new OTP record in MongoDB.
    const otpRecord = await EmailOTP.create({

        // Connect this OTP record to the user who requested it.
        user: user._id,

        // Store the user's email address.
        email: user.email,

        // Store the purpose of this OTP.
        // This tells us whether it is for email verification or login.
        purpose,

        // Store only the hashed OTP, not the original six-digit code.
        otpHash,

        // Set the expiry time to 10 minutes from the current time.
        expiresAt: new Date(Date.now() + OTP_EXPIRY),

        // Start the failed-attempt counter at zero.
        attempts: 0,

        // Store the maximum number of attempts allowed.
        maxAttempts: MAX_OTP_ATTEMPTS,

        // Store the current time as the time this OTP was sent.
        lastSentAt: new Date(),
    });


    // Try to send the email.
    // If sending fails, the catch block below handles the failure.
    try {

        // Use the configured email transporter to send the OTP email.
        await transporter.sendMail({

            // Set the sender email address using the environment variable.
            from: process.env.GMAIL_USER,

            // Send the email to the user's registered email address.
            to: user.email,


            // Choose the email subject based on the OTP purpose.
            // If the purpose is email verification, use the first subject.
            // Otherwise, use the login verification subject.
            subject:
                purpose === "email-verification"
                    ? "Verify your MMTP account"
                    : "Your MMTP login verification code",


            // Plain-text version of the email.
            // The + operator joins these three strings together.
            text:
                `Your MMTP verification code is ${otp}. ` +
                `It expires in 10 minutes. ` +
                `Do not share this code with anyone.`,


            // HTML version of the email.
            // Backticks allow us to write multiple lines of HTML
            // and insert the OTP using ${otp}.
            html: `
                <div style="font-family: Arial, sans-serif; padding: 20px;">
                    <h2>MMTP Verification</h2>

                    <p>Your verification code is:</p>

                    <h1 style="letter-spacing: 8px;">
                        ${otp}
                    </h1>

                    <p>This code expires in 10 minutes.</p>

                    <p>
                        Never share this code with anyone.
                    </p>
                </div>
            `,
        });


        // If sendMail() succeeds, return true to indicate success.
        return true;


    } catch (error) {

        // If the email could not be sent, delete the OTP record we just created.
        // This prevents an OTP from remaining active when the user never received it.
        await EmailOTP.deleteOne({
            _id: otpRecord._id,
        });


        // Print the email error message in the backend terminal.
        // This helps us debug email-sending problems.
        console.error("OTP email error:", error.message);


        // Throw a new error so the controller that called this function
        // can handle the failed email operation.
        throw new Error("OTP email could not be sent");
    }
}


// ------------------------------------------------------------
// HELPER FUNCTION 4: COMPLETE LOGIN
// ------------------------------------------------------------

// This asynchronous helper completes login after the required verification.
// It receives the user document and Express response object.
async function completeLogin(user, res) {

    // Update the user's last successful login time.
    user.lastLogin = new Date();


    // Save the updated user document in MongoDB.
    await user.save();


    // Create a JWT only after the required verification is successful.
    const token = createToken(user);


    // Send a successful login response to the frontend.
    return res.status(200).json({

        // Human-readable success message.
        message: "Login successful",

        // Send the JWT so the frontend can use it for authenticated requests.
        token,

        // Send only the safe user information.
        // The password hash is not included.
        user: getSafeUser(user),
    });
}


// ------------------------------------------------------------
// HELPER FUNCTION 5: CREATE A TRUSTED DEVICE
// ------------------------------------------------------------

// This asynchronous helper registers the current browser/device as trusted.
// It receives the user, request and response objects.
async function createTrustedDevice(user, req, res) {

    // Admin accounts are not allowed to use trusted devices.
    // Admins must complete OTP verification on every login.
    if (user.role === "admin") {
        return;
    }


    // Set the trusted-device duration based on the user's role.
    // Lenders get 3 days.
    // Renters get 30 days.
    const trustedDays =
        user.role === "lender" ? 3 : 30;


    // Generate a new secure random trusted-device token.
    const token = generateDeviceToken();


    // Hash the token before storing it in MongoDB.
    // The original token will be sent to the browser in a cookie.
    const tokenHash = hashDeviceToken(token);


    // Calculate the expiry date of this trusted device.
    // Convert trustedDays into milliseconds and add it to the current time.
    const expiresAt = new Date(
        Date.now() + trustedDays * 24 * 60 * 60 * 1000
    );


    // Create and save the trusted-device record in MongoDB.
    await TrustedDevice.create({

        // Connect this trusted device to the user.
        user: user._id,

        // Store the hashed token, not the original token.
        tokenHash,

        // Store the browser's user-agent string as the device name.
        // If it is missing, use "Unknown device".
        deviceName: req.headers["user-agent"] || "Unknown device",

        // Store the user-agent string.
        // If it is missing, store an empty string.
        userAgent: req.headers["user-agent"] || "",

        // Store the trusted-device expiry date.
        expiresAt,

        // Store the current time as the last-used time.
        lastUsedAt: new Date(),
    });


    // Send the original device token to the browser through a cookie.
    // The original token is not saved in MongoDB.
    res.cookie(DEVICE_COOKIE, token, {

        // Prevent JavaScript running in the browser from reading this cookie.
        httpOnly: true,

        // Use secure cookies in production.
        // Secure cookies are sent only over HTTPS.
        secure: process.env.NODE_ENV === "production",

        // Configure cross-site cookie behaviour.
        // Production uses "none"; development uses "lax".
        sameSite:
            process.env.NODE_ENV === "production"
                ? "none"
                : "lax",

        // Make the browser cookie expire at the same time as the database record.
        expires: expiresAt,

        // Make the cookie available across the website's paths.
        path: "/",
    });
}


// ------------------------------------------------------------
// CONTROLLER 1: REGISTER USER
// ------------------------------------------------------------

// Create a new renter account and send an email-verification OTP.
// Express calls this function when the registration route is requested.
export async function registerUser(req, res) {

    // try allows us to handle errors that happen during registration.
    try {

        // Extract the registration fields from the request body.
        // let is used because we normalize and reassign some of these values.
        let {
            email,
            firstName,
            lastName,
            password,
            confirmPassword,
            phone,
        } = req.body;


        // Remove unnecessary spaces from the email and convert it to lowercase.
        email = email?.trim().toLowerCase();

        // Remove unnecessary spaces from the first name.
        firstName = firstName?.trim();

        // Remove unnecessary spaces from the last name.
        lastName = lastName?.trim();

        // Remove unnecessary spaces from the phone number.
        phone = phone?.trim();


        // Check whether any required registration field is missing or empty.
        if (
            !email ||
            !firstName ||
            !lastName ||
            !password ||
            !confirmPassword ||
            !phone
        ) {

            // Stop registration and tell the frontend that all fields are required.
            return res.status(400).json({
                message: "All fields are required",
            });
        }


        // Create a regular expression that accepts Gmail addresses only.
        // The i flag makes the matching case-insensitive.
        const emailRegex =
            /^[a-zA-Z0-9._%+-]+@gmail\.com$/i;


        // Check whether the email matches our Gmail format.
        if (!emailRegex.test(email)) {

            // Reject an email address that does not match the pattern.
            return res.status(400).json({
                message: "Please enter a valid Gmail address.",
            });
        }


        // Make sure the password is a string before validating it.
        if (typeof password !== "string") {

            // Reject a password with an unexpected data type.
            return res.status(400).json({
                message: "Invalid password",
            });
        }


        // Check whether the password and confirmation password match.
        if (password !== confirmPassword) {

            // Stop registration if the two password values are different.
            return res.status(400).json({
                message: "Passwords do not match",
            });
        }


        // Call our password validation utility.
        // It returns an array containing any password requirements that failed.
        const passwordErrors = validatePassword(password);


        // If the returned array contains one or more errors, reject the password.
        if (passwordErrors.length > 0) {

            // join(", ") converts the array of errors into one readable string.
            return res.status(400).json({
                message: `Password must contain ${passwordErrors.join(", ")}.`,
            });
        }


        // Check whether the phone number contains 10 to 15 digits only.
        // ^ means the beginning of the string.
        // \d means a digit.
        // {10,15} means between 10 and 15 digits.
        // $ means the end of the string.
        if (!/^\d{10,15}$/.test(phone)) {

            // Reject a phone number that does not match the required format.
            return res.status(400).json({
                message: "Invalid phone number",
            });
        }


        // Search MongoDB for an existing user with this email address.
        const existingUser = await User.findOne({ email });


        // If a user with this email already exists, do not create another account.
        if (existingUser) {

            // HTTP 409 means Conflict.
            return res.status(409).json({
                message: "User already exists",
            });
        }


        // Hash the password using bcrypt.
        // Add the secret pepper to the password before hashing.
        // The number 10 is the bcrypt salt-rounds/cost parameter.
        const hashedPassword = await bcrypt.hash(
            password + pepper,
            10
        );


        // Create the new user document in MongoDB.
        // New users are assigned the renter role automatically.
        const user = await User.create({

            // Save the normalized email.
            email,

            // Save the first name.
            firstName,

            // Save the last name.
            lastName,

            // Save the bcrypt password hash, not the original password.
            password: hashedPassword,

            // Save the phone number.
            phone,

            // Every newly registered user starts as a renter.
            role: "renter",

            // The email is not verified yet.
            isEmailVerified: false,
        });


        // Generate a new email-verification OTP, store its hash and send the email.
        await sendOTPEmail(
            user,
            "email-verification"
        );


        // Return HTTP 201 because a new user account has been created.
        // Do not issue a JWT yet because the email has not been verified.
        return res.status(201).json({
            message: "Registration successful. Please verify your email.",
            requiresEmailVerification: true,
            email: user.email,
            userId: user._id,
        });


    } catch (error) {

        // MongoDB duplicate-key error code 11000 means a unique value already exists.
        // This also helps handle two registration requests that try to use the same email.
        if (error.code === 11000) {

            return res.status(409).json({
                message: "User already exists",
            });
        }


        // Print the registration error message in the backend terminal.
        console.error("Register error:", error.message);


        // Send a general server error response to the frontend.
        return res.status(500).json({
            message:
                "Registration failed. Please try again.",
        });
    }
}


// ------------------------------------------------------------
// CONTROLLER 2: LOGIN USER
// ------------------------------------------------------------

// Check the user's password, email-verification status and trusted device.
// If OTP is required, send a login OTP.
// Otherwise, complete login.
export async function loginUser(req, res) {

    try {

        // Extract email and password from the frontend request body.
        let { email, password } = req.body;


        // Remove spaces from the email and convert it to lowercase.
        email = email?.trim().toLowerCase();


        // Make sure both email and password have been provided.
        if (!email || !password) {

            return res.status(400).json({
                message: "Email and password are required",
            });
        }


        // Accept Gmail addresses only.
        const emailRegex =
            /^[a-zA-Z0-9._%+-]+@gmail\.com$/i;


        // Reject an email address that does not match the Gmail pattern.
        if (!emailRegex.test(email)) {

            return res.status(400).json({
                message: "Please enter a valid Gmail address.",
            });
        }


        // Make sure the password is a string and has at least 8 characters.
        if (
            typeof password !== "string" ||
            password.length < 8
        ) {

            return res.status(400).json({
                message: "Password must be at least 8 characters",
            });
        }


        // Find the user document using the normalized email address.
        const user = await User.findOne({ email });


        // If no user is found, reject the login attempt.
        if (!user) {

            // Use a general error message rather than revealing whether
            // an email address is registered.
            return res.status(401).json({
                message: "Invalid email or password",
            });
        }


        // Check whether the administrator has blocked this account.
        if (user.isBlocked) {

            // Prevent blocked users from logging in.
            return res.status(403).json({
                message:
                    "Your account is blocked. Please contact support.",
            });
        }


        // Compare the submitted password plus pepper with the stored bcrypt hash.
        // bcrypt.compare() returns true if the password matches.
        const isPasswordValid = await bcrypt.compare(
            password + pepper,
            user.password
        );


        // If the password is incorrect, reject the login.
        if (!isPasswordValid) {

            return res.status(401).json({
                message: "Invalid email or password",
            });
        }


        // Check whether the user's email address has been verified.
        if (!user.isEmailVerified) {

            // Send another email-verification OTP.
            await sendOTPEmail(
                user,
                "email-verification"
            );


            // Tell the frontend that email verification is required.
            // No login JWT is issued here.
            return res.status(200).json({
                message: "Please verify your email first.",
                requiresEmailVerification: true,
                email: user.email,
                userId: user._id,
            });
        }


        // Admin accounts must complete OTP verification on every login.
        // Renters and lenders can skip OTP when using a valid trusted device.
        if (user.role !== "admin") {

            // Read the trusted-device cookie from the incoming request.
            // Optional chaining avoids an error if req.cookies is missing.
            const deviceToken =
                req.cookies?.[DEVICE_COOKIE];


            // If a trusted-device cookie exists, validate it.
            if (deviceToken) {

                // Hash the browser's original device token.
                // MongoDB stores the hash, not the original token.
                const tokenHash =
                    hashDeviceToken(deviceToken);


                // Find a matching trusted-device record.
                const trustedDevice =
                    await TrustedDevice.findOne({

                        // The trusted device must belong to this user.
                        user: user._id,

                        // The stored hash must match the submitted token hash.
                        tokenHash,

                        // The trusted device must not have expired.
                        // $gt means greater than the current date.
                        expiresAt: { $gt: new Date() },
                    });


                // If a valid trusted-device record is found, skip OTP.
                if (trustedDevice) {

                    // Update the last-used time for this trusted device.
                    trustedDevice.lastUsedAt = new Date();


                    // Save the updated trusted-device record.
                    await trustedDevice.save();


                    // Complete login without requesting another OTP.
                    return completeLogin(user, res);
                }
            }
        }


        // If the device is not trusted, send a login verification OTP.
        // Admins also reach this step because they cannot use trusted devices.
        await sendOTPEmail(user, "login");


        // Tell the frontend that the user must enter the login OTP.
        return res.status(200).json({
            message: "OTP verification required.",
            requiresOTP: true,
            email: user.email,
            userId: user._id,
            role: user.role,
        });


    } catch (error) {

        // Print the login error message in the backend terminal.
        console.error("Login error:", error.message);


        // Return a general error response.
        return res.status(500).json({
            message: "Login failed. Please try again.",
        });
    }
}


// ------------------------------------------------------------
// CONTROLLER 3: VERIFY EMAIL OTP
// ------------------------------------------------------------

// Verify the OTP sent to a newly registered user's email address.
// After successful verification, complete login.
export async function verifyEmailOTP(req, res) {

    try {

        // Extract the email and OTP submitted by the frontend.
        let { email, otp } = req.body;


        // Normalize the email address.
        email = email?.trim().toLowerCase();


        // Check that both email and OTP have been submitted.
        if (!email || !otp) {

            return res.status(400).json({
                message: "Email and OTP are required",
            });
        }


        // Find the user using the normalized email.
        const user = await User.findOne({ email });


        // If the user does not exist, return a not-found response.
        if (!user) {

            return res.status(404).json({
                message: "User not found",
            });
        }


        // Prevent blocked users from verifying their email.
        if (user.isBlocked) {

            return res.status(403).json({
                message: "Your account is blocked",
            });
        }


        // Check whether the email has already been verified.
        if (user.isEmailVerified) {

            return res.status(400).json({
                message: "Email is already verified",
            });
        }


        // Find the OTP record for this user and the email-verification purpose.
        const otpRecord = await EmailOTP.findOne({
            user: user._id,
            purpose: "email-verification",
        });


        // If no OTP record exists, ask the user to request another OTP.
        if (!otpRecord) {

            return res.status(400).json({
                message: "OTP not found. Please request a new OTP.",
            });
        }


        // Check whether the OTP expiry date is earlier than or equal to now.
        if (otpRecord.expiresAt <= new Date()) {

            // Delete the expired OTP record.
            await EmailOTP.deleteOne({
                _id: otpRecord._id,
            });


            return res.status(400).json({
                message: "OTP expired. Please request a new OTP.",
            });
        }


        // Check whether the user has already used all allowed attempts.
        if (otpRecord.attempts >= otpRecord.maxAttempts) {

            // Delete the OTP after the maximum attempts have been reached.
            await EmailOTP.deleteOne({
                _id: otpRecord._id,
            });


            return res.status(429).json({
                message: "Too many attempts. Request a new OTP.",
            });
        }


        // Convert the submitted OTP into a string and hash it.
        // We compare the submitted hash with the hash stored in MongoDB.
        const submittedHash = hashOTP(String(otp));


        // Compare the two hashes using a timing-safe comparison.
        // Buffer.from() converts the hexadecimal strings into Buffer objects.
        // The ! operator means we enter this block when the hashes do not match.
        if (
            !crypto.timingSafeEqual(
                Buffer.from(submittedHash),
                Buffer.from(otpRecord.otpHash)
            )
        ) {

            // Increase the failed OTP-attempt counter by one.
            otpRecord.attempts += 1;


            // Save the updated attempt count in MongoDB.
            await otpRecord.save();


            // Reject the incorrect OTP and tell the frontend how many attempts remain.
            return res.status(400).json({
                message: "Invalid OTP",
                remainingAttempts:
                    otpRecord.maxAttempts - otpRecord.attempts,
            });
        }


        // The OTP is correct.
        // Mark the user's email address as verified.
        user.isEmailVerified = true;


        // Save the updated user document in MongoDB.
        await user.save();


        // Delete the OTP because it has already been used successfully.
        await EmailOTP.deleteOne({
            _id: otpRecord._id,
        });


        // Email verification is complete.
        // Complete login, update lastLogin and issue the JWT.
        return completeLogin(user, res);


    } catch (error) {

        // Print the email-verification error in the backend terminal.
        console.error("Email verification error:", error.message);


        // Return a general server error response.
        return res.status(500).json({
            message: "Email verification failed",
        });
    }
}


// ------------------------------------------------------------
// CONTROLLER 4: VERIFY LOGIN OTP
// ------------------------------------------------------------

// Verify the OTP sent during login.
// This completes the additional verification step for renter, lender and admin.
export async function verifyLoginOTP(req, res) {

    try {

        // Extract the email, OTP and trustDevice choice from the request body.
        let { email, otp, trustDevice } = req.body;


        // Normalize the email address.
        email = email?.trim().toLowerCase();


        // Make sure the email and OTP have been provided.
        if (!email || !otp) {

            return res.status(400).json({
                message: "Email and OTP are required",
            });
        }


        // Find the user using the email address.
        const user = await User.findOne({ email });


        // If the user does not exist, reject the verification request.
        if (!user) {

            return res.status(401).json({
                message: "Invalid verification request",
            });
        }


        // Do not allow blocked users to complete login.
        if (user.isBlocked) {

            return res.status(403).json({
                message: "Your account is blocked",
            });
        }


        // The email must already be verified before login OTP can be accepted.
        if (!user.isEmailVerified) {

            return res.status(403).json({
                message: "Please verify your email first",
            });
        }


        // Find the OTP record created for login.
        const otpRecord = await EmailOTP.findOne({
            user: user._id,
            purpose: "login",
        });


        // If there is no login OTP record, ask the user to log in again.
        if (!otpRecord) {

            return res.status(400).json({
                message: "OTP not found. Please login again.",
            });
        }


        // Check whether the login OTP has expired.
        if (otpRecord.expiresAt <= new Date()) {

            // Delete the expired OTP.
            await EmailOTP.deleteOne({
                _id: otpRecord._id,
            });


            return res.status(400).json({
                message: "OTP expired. Please login again.",
            });
        }


        // Check whether the maximum number of incorrect attempts has been reached.
        if (otpRecord.attempts >= otpRecord.maxAttempts) {

            // Delete the OTP after too many attempts.
            await EmailOTP.deleteOne({
                _id: otpRecord._id,
            });


            return res.status(429).json({
                message: "Too many attempts. Please login again.",
            });
        }


        // Convert the submitted OTP into a string and hash it.
        const submittedHash = hashOTP(String(otp));


        // Compare the submitted hash with the hash stored in MongoDB.
        // timingSafeEqual() performs the comparison in a timing-safe way.
        if (
            !crypto.timingSafeEqual(
                Buffer.from(submittedHash),
                Buffer.from(otpRecord.otpHash)
            )
        ) {

            // Increase the number of failed attempts.
            otpRecord.attempts += 1;


            // Save the updated attempt count.
            await otpRecord.save();


            // Return an invalid-OTP response and show remaining attempts.
            return res.status(400).json({
                message: "Invalid OTP",
                remainingAttempts:
                    otpRecord.maxAttempts - otpRecord.attempts,
            });
        }


        // The OTP is correct.
        // Delete it so it cannot be reused.
        await EmailOTP.deleteOne({
            _id: otpRecord._id,
        });


        // Admins are never allowed to trust a device.
        // A renter or lender can request to trust the current device.
        if (
            trustDevice === true &&
            user.role !== "admin"
        ) {

            // Create the trusted-device database record and browser cookie.
            await createTrustedDevice(
                user,
                req,
                res
            );
        }


        // Complete login after successful OTP verification.
        // This updates lastLogin and returns the JWT and safe user data.
        return completeLogin(user, res);


    } catch (error) {

        // Print the login-OTP verification error in the backend terminal.
        console.error("Login OTP error:", error.message);


        // Return a general server error response.
        return res.status(500).json({
            message: "OTP verification failed",
        });
    }
}


// ------------------------------------------------------------
// CONTROLLER 5: RESEND OTP
// ------------------------------------------------------------

// Resend an OTP for email verification or login.
// The purpose is selected based on whether the user's email is verified.
export async function resendOTP(req, res) {

    try {

        // Extract the email value from the request body.
        let { email } = req.body;


        // Handle a normal email string and an accidentally nested email object.
        // For example, if email is { email: "user@gmail.com" },
        // extract the actual email string from the object.
        if (typeof email === "object" && email !== null) {
            email = email.email;
        }


        // Make sure email is a non-empty string before calling trim().
        if (typeof email !== "string" || !email.trim()) {

            return res.status(400).json({
                message: "A valid email address is required",
            });
        }


        // Remove unnecessary spaces and convert the email to lowercase.
        email = email.trim().toLowerCase();


        // Find the user in MongoDB.
        const user = await User.findOne({ email });


        // If the user does not exist, return a not-found response.
        if (!user) {

            return res.status(404).json({
                message: "User not found",
            });
        }


        // Do not allow blocked users to request another OTP.
        if (user.isBlocked) {

            return res.status(403).json({
                message: "Your account is blocked",
            });
        }


        // Decide which kind of OTP the user needs.
        // Unverified users need email verification.
        // Verified users need a login OTP.
        const purpose = user.isEmailVerified
            ? "login"
            : "email-verification";


        // Find an existing OTP for this user and purpose.
        const existingOTP = await EmailOTP.findOne({
            user: user._id,
            purpose,
        });


        // Check whether an existing OTP was sent recently.
        if (existingOTP && existingOTP.lastSentAt) {

            // Calculate how many milliseconds have passed since the last OTP was sent.
            const timeSinceLastSent =
                Date.now() - existingOTP.lastSentAt.getTime();


            // If fewer than 60 seconds have passed, do not send another OTP.
            if (timeSinceLastSent < OTP_RESEND_COOLDOWN) {

                // Calculate how many whole seconds the user must still wait.
                const remainingSeconds = Math.ceil(
                    (OTP_RESEND_COOLDOWN - timeSinceLastSent) / 1000
                );


                // Return HTTP 429 because the user has requested too many OTPs too quickly.
                return res.status(429).json({
                    message: `Please wait ${remainingSeconds} seconds before requesting another OTP.`,
                    remainingSeconds,
                });
            }
        }


        // The cooldown has passed, so generate and send a new OTP.
        await sendOTPEmail(user, purpose);


        // Tell the frontend that the OTP was sent successfully.
        return res.status(200).json({
            message: "OTP sent successfully",
        });


    } catch (error) {

        // Print the complete error object in the backend terminal for debugging.
        console.error("Resend OTP error:", error);


        // Return a general error response if the OTP could not be resent.
        return res.status(500).json({
            message: "Unable to resend OTP",
        });
    }
}