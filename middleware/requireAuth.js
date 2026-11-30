// Middleware to protect routes that require authentication.

export default function requireAuth(req, res, next) {

    // Check whether a valid user was attached by the JWT middleware.
    if (!req.user || !req.user.id) {
        return res.status(401).json({
            message: "Please login to access this resource",
        });
    }

    // If the user is authenticated, continue to the next middleware.
    next();
}