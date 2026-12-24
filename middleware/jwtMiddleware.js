// Import the jsonwebtoken package.
// We use this package to verify JWT tokens sent by the frontend.
import jwt from 'jsonwebtoken'

// Import dotenv.
// dotenv allows us to read environment variables from our .env file.
import dotenv from 'dotenv'

// Load the environment variables from the .env file.
// After this, we can access variables such as process.env.JWT_SECRET.
dotenv.config()


// Create and export the authorizeUser middleware function.
// "export default" allows other files to import this function as their default import.
// "req" represents the incoming HTTP request.
// "res" represents the HTTP response we can send back to the frontend.
// "next" is a function that passes control to the next middleware or route handler.
export default function authorizeUser(req, res, next) {

    // Read the Authorization header from the incoming request.
    // The frontend usually sends the JWT in this format:
    // "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6..."
    const header = req.header("Authorization")


    // Check whether an Authorization header was provided.
    // "!= null" checks that the value is not null or undefined.
    if (header != null) {

        // Remove the text "Bearer " from the beginning of the header.
        // We want to extract the actual JWT token.
        // Example:
        // "Bearer abc123" becomes "abc123".
        const token = header.replace("Bearer ", "")


        // Verify the JWT token.
        // jwt.verify() checks whether the token has a valid signature.
        // It also checks the expiration time if the token contains an exp value.
        //
        // First argument: the JWT token received from the frontend.
        // Second argument: the secret key stored in our backend .env file.
        // Third argument: a callback function that receives the verification result.
        jwt.verify(token, process.env.JWT_SECRET,

            // This callback runs after JWT verification finishes.
            // "err" contains an error if verification fails.
            // "decoded" contains the decoded JWT payload if verification succeeds.
            (err, decoded) => {

                // Check whether verification failed or no decoded payload was returned.
                if (err || decoded == null) {

                    // Send an HTTP 401 Unauthorized response to the frontend.
                    // The message tells the user to log in again.
                    res.status(401).json({
                        message: "Invalid token please login again"
                    })

                } else {

                    // The token is valid.
                    // Attach the decoded JWT payload to the request object.
                    // Other middleware and route handlers can now access req.user.
                    req.user = decoded

                    // Continue to the next middleware or route handler.
                    next()
                }
            }
        )

    } else {

        // No Authorization header was provided.
        // In this original implementation, we still allow the request to continue.
        // This is useful only when a route is designed to allow guest requests.
        next()
    }
}