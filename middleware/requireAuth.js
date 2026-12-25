// This middleware protects routes that require an authenticated user.
// It checks whether the previous middleware has attached user information
// to the incoming request and whether that user information contains an ID.


// Export this function as the default export.
// Other backend files can import it and use it in Express routes.
//
// "req"  = the incoming HTTP request.
// "res"  = the HTTP response sent back to the frontend.
// "next" = the function that continues to the next middleware or controller.
export default function requireAuth(req, res, next) {

    // Check whether the user information is missing.
    //
    // req.user is normally attached by an earlier authentication middleware,
    // such as authorizeUser, after successfully verifying a JWT.
    //
    // !req.user means there is no user information.
    //
    // !req.user.id means the user information exists,
    // but it does not contain a user ID.
    //
    // The || operator means OR.
    // If either condition is true, the user is not accepted.
    if (!req.user || !req.user.id) {

        // Stop the middleware and send an HTTP 401 Unauthorized response.
        // This tells the frontend that the user must log in to access this resource.
        return res.status(401).json({
            message: "Please login to access this resource",
        });
    }

    // If we reach this line, req.user exists and req.user.id is available.
    //
    // Allow Express to continue to the next middleware or route controller.
    next();
}