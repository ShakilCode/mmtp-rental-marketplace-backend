// Export the authorizerole function so other backend files can import it.
// This function receives one or more roles that are allowed to access a route.
//
// "...allowedrole" is called a REST parameter.
// It collects all arguments passed to this function into an array.
//
// Example:
// authorizerole("admin")              -> ["admin"]
// authorizerole("admin", "lender")    -> ["admin", "lender"]
export function authorizerole(...allowedrole) {

    // Return another function.
    // This returned function is the actual Express middleware.
    //
    // "req" = incoming HTTP request.
    // "res" = HTTP response sent back to the frontend.
    // "next" = tells Express to continue to the next middleware or route.
    //
    // We return this function because we first need to receive
    // the allowed roles, and then check the user's role in each request.
    return (req, res, next) => {

        // STEP 1: Check whether a user was identified by an earlier middleware.
        //
        // The JWT middleware should verify the token and attach the decoded
        // user information to req.user.
        //
        // If req.user does not exist, we cannot check the user's role.
        if (!req.user) {

            // Return an HTTP 401 Unauthorized response.
            // The "return" stops this middleware from continuing.
            return res.status(401).json({
                message: "Unauthorized - No user found"
            })
        }

        // STEP 2: Check whether the user's role is allowed.
        //
        // allowedrole is an array containing the roles permitted to access
        // this route.
        //
        // includes() checks whether that array contains the user's role.
        //
        // The "!" reverses the result:
        // If the user's role is NOT in the allowedrole array,
        // access must be denied.
        if (!allowedrole.includes(req.user.role)) {

            // Return an HTTP 403 Forbidden response.
            // The user has been identified, but their role does not
            // have permission to access this route.
            return res.status(403).json({
                message: "Access denied"
            })
        }

        // STEP 3: The user exists and has an allowed role.
        //
        // Call next() to allow the request to continue to the next
        // middleware or route controller.
        next()
    }
}