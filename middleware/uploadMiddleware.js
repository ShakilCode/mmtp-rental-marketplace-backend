import multer from "multer";

// Import the Multer library.
// Multer helps Express receive files uploaded by the frontend.


// Tell Multer to keep uploaded files temporarily in the computer's memory (RAM).
// It does NOT automatically save the images to a folder or database.
const storage = multer.memoryStorage();


// Create a Multer upload configuration.
const upload = multer({

    // Tell Multer which storage method to use.
    // Here, we are using memoryStorage() defined above.
    storage,

    // Set restrictions for incoming file uploads.
    limits: {

        // Maximum size allowed for EACH uploaded file is 5 MB.
        // 5 * 1024 * 1024 = 5,242,880 bytes = 5 MB.
        fileSize: 5 * 1024 * 1024,

        // Allow a maximum of 10 files in one upload request.
        files: 10
    },

    // Decide which types of files are allowed.
    // Multer calls this function for each uploaded file.
    // req = incoming Express request.
    // file = information about the uploaded file.
    // callback = tells Multer whether to accept or reject the file.
    fileFilter: (req, file, callback) => {

        // Create an array containing the MIME types we allow.
        const allowedTypes = [
            "image/jpeg",  // JPEG / JPG images
            "image/png",   // PNG images
            "image/webp"   // WebP images
        ];

        // Check whether the uploaded file's MIME type
        // exists inside our allowedTypes array.
        if (!allowedTypes.includes(file.mimetype)) {

            // Reject the file and return an error.
            // This prevents the file from being accepted by Multer.
            return callback(
                new Error("Only JPEG, PNG and WebP images are allowed.")
            );
        }

        // If the MIME type is allowed, accept the file.
        // null means there is no error.
        // true means accept this file.
        callback(null, true);
    }
});


// Create and export middleware for uploading product images.
// Other files, such as product routes, can import this function.
export const uploadProductImages = (req, res, next) => {

    // Configure Multer to accept multiple files from a field named "images".
    // The maximum number of files accepted by this array upload is 10.
    //
    // upload.array(...) creates the actual Multer middleware.
    // (req, res, ...) executes that middleware for this request.
    upload.array("images", 10)(req, res, (error) => {

        // Check whether Multer encountered an upload error.
        if (error) {

            // Send an HTTP 400 response to the frontend.
            // error.message contains the reason for the failure.
            // return stops this middleware after sending the response.
            return res.status(400).json({
                message: error.message
            });
        }

        // If there was no upload error, continue to the next
        // middleware or controller in the Express route.
        next();
    });
};