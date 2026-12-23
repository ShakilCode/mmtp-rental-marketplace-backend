// Import Nodemailer.
// Nodemailer is a Node.js library that allows our backend
// to send emails using an email service such as Gmail.
import nodemailer from "nodemailer";

// Import dotenv.
// dotenv reads environment variables from our .env file
// and makes them available through process.env.
import dotenv from "dotenv";

// Load the environment variables from the .env file.
// After this line, we can access values such as
// process.env.GMAIL_USER and process.env.GMAIL_APP_PASSWORD.
dotenv.config();

// Create a transporter for sending MMTP emails through Gmail.
// A transporter manages the connection between our backend
// and Gmail. We create it once and reuse it whenever
// another part of the backend needs to send an email.
const transporter = nodemailer.createTransport({

    // Tell Nodemailer that we want to use Gmail.
    // Nodemailer already knows Gmail's connection settings.
    service: "gmail",

    // Authentication details required by Gmail.
    // Gmail needs to identify the account sending the emails.
    auth: {

        // Read the Gmail email address from the .env file.
        // This is the account MMTP uses to send emails.
        user: process.env.GMAIL_USER,

        // Read the Gmail App Password from the .env file.
        // We use an App Password instead of exposing
        // the normal Gmail account password.
        pass: process.env.GMAIL_APP_PASSWORD,
    },
});

// Create an asynchronous function to verify the Gmail connection.
//
// We can call this function when the backend starts.
// It checks whether Nodemailer can connect and authenticate
// using the Gmail configuration above.
//
// This function does not send an email.
export async function verifyEmailConnection() {

    // try contains the code that might produce an error.
    try {

        // Ask Nodemailer to verify the email connection.
        // await waits until the verification operation finishes.
        await transporter.verify();

        // Display this message if verification succeeds.
        console.log("Email server is ready");

    } catch (error) {

        // If verification fails, handle the error here.
        // error.message gives us the actual error description.
        console.error(
            "Email server connection failed:",
            error.message
        );
    }
}

// Export the transporter as the default export.
//
// Other files, such as controllers, can import this transporter
// and use transporter.sendMail() to send emails.
//
// Example:
// import transporter from "../config/emailConfig.js";
export default transporter;