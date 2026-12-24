// Import Node.js's built-in crypto module.
//
// "crypto" provides functions for secure random number generation
// and cryptographic operations such as hashing.
//
// It is built into Node.js, so we do not need to install it separately.
import crypto from "crypto";

// ------------------------------------------------------
// 1. GENERATE OTP
// ------------------------------------------------------

// This function generates a random six-digit OTP.
//
// OTP means One-Time Password.
// We can use this OTP for email verification and login verification.
//
// export = Makes this function available to other files.
// function = Declares a JavaScript function.
// generateOTP = The function's name.
export function generateOTP() {

    // crypto.randomInt(100000, 1000000)
    // Generates a cryptographically secure random integer.
    //
    // The minimum value is 100000 (included).
    // The maximum value is 1000000 (excluded).
    //
    // Therefore, possible results are:
    // 100000, 100001, 100002, ... 999999.
    //
    // Every possible result contains exactly six digits.
    //
    // .toString()
    // Converts the generated number into a string.
    //
    // Why convert it into a string?
    // OTPs are codes that we display, send through email,
    // compare and hash. We do not need to perform mathematical
    // calculations with them.
    return crypto.randomInt(100000, 1000000).toString();
}

// ------------------------------------------------------
// 2. HASH OTP
// ------------------------------------------------------

// This function converts an OTP into a SHA-256 hash.
//
// We should not store the original OTP directly in MongoDB.
// Instead, we store its hash.
//
// When the user enters an OTP later, we hash the entered OTP
// and compare the new hash with the hash stored in MongoDB.
//
// The original OTP is not needed for this comparison.
export function hashOTP(otp) {

    // crypto.createHash("sha256")
    // Creates a SHA-256 hashing operation.
    //
    // SHA-256 is a cryptographic hash algorithm.
    // It produces a fixed-length hash from the input data.
    //
    // .update(otp)
    // Supplies the OTP string as the data to be hashed.
    //
    // .digest("hex")
    // Finishes the hashing operation and returns the result
    // as a hexadecimal string.
    //
    // The SHA-256 result contains 256 bits,
    // represented as 64 hexadecimal characters.
    return crypto
        .createHash("sha256")
        .update(otp)
        .digest("hex");
}

// ------------------------------------------------------
// 3. GENERATE TRUSTED DEVICE TOKEN
// ------------------------------------------------------

// This function generates a random token for a trusted device.
//
// In MMTP, a trusted device feature can allow a user to avoid
// repeating certain login verification steps on a recognized device.
//
// The generated token is a secret value.
// It should be handled carefully and should not be exposed.
export function generateDeviceToken() {

    // crypto.randomBytes(32)
    // Generates 32 cryptographically secure random bytes.
    //
    // One byte contains 8 bits.
    // Therefore, 32 bytes contain 256 bits of random data.
    //
    // .toString("hex")
    // Converts those random bytes into hexadecimal text.
    //
    // Each byte becomes two hexadecimal characters.
    // Therefore, the final token contains 64 hexadecimal characters.
    //
    // This gives us a token with 256 bits of random data.
    return crypto.randomBytes(32).toString("hex");
}

// ------------------------------------------------------
// 4. HASH TRUSTED DEVICE TOKEN
// ------------------------------------------------------

// This function hashes a trusted device token before it is stored.
//
// We should not store the original trusted device token
// directly in the database.
//
// Instead:
// 1. Generate the original token.
// 2. Give the original token to the client through a secure process.
// 3. Store only its hash in MongoDB.
// 4. When the token is presented again, hash it.
// 5. Compare the calculated hash with the stored hash.
export function hashDeviceToken(token) {

    // Create a SHA-256 hashing operation.
    // Pass the original device token into the hash operation.
    // Return the resulting hash as hexadecimal text.
    //
    // This uses the same hashing algorithm as hashOTP(),
    // but the input is a trusted device token instead of an OTP.
    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
}