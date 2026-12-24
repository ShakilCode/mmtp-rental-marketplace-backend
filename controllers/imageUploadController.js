// Import the Supabase client that was configured in config/supabase.js.
// We use this client to upload images to Supabase Storage.
import supabase from "../config/supabase.js";

// Import randomUUID from Node.js's built-in crypto module.
// It generates a unique ID that we can use as an image filename.
import { randomUUID } from "crypto";

// Import fileTypeFromBuffer from the file-type package.
// It checks the actual contents of a file to identify its real file type.
import { fileTypeFromBuffer } from "file-type";


// Controller function for uploading product images to Supabase Storage.
// This function receives the uploaded files from the Multer middleware.
export const uploadProductImages = async (req, res) => {

    // Get the name of the Supabase Storage bucket from the environment variables.
    // A bucket is a storage container where uploaded images are kept.
    const bucket = process.env.SUPABASE_BUCKET;

    // Create an empty array to remember the paths of successfully uploaded images.
    // We need these paths if we have to remove uploaded images after an error.
    const uploadedPaths = [];

    try {

        // Check whether Multer received any files.
        // req.files contains the files uploaded by the frontend.
        if (!req.files || req.files.length === 0) {

            // If no files were selected, stop and return a Bad Request response.
            return res.status(400).json({
                message: "Please select at least one image."
            });
        }


        // Define the image file types that this controller allows.
        // The file extension is used as the key.
        // The MIME type is the expected type for that extension.
        const allowedTypes = {
            jpg: "image/jpeg",
            png: "image/png",
            webp: "image/webp"
        };


        // VALIDATE THE ACTUAL FILE CONTENTS

        // Go through every uploaded file one by one.
        for (const file of req.files) {

            // Read the file's actual binary data and detect its real file type.
            // file.buffer contains the image data provided by Multer memoryStorage.
            const detectedType = await fileTypeFromBuffer(file.buffer);

            // Check three things:
            // 1. Whether the file type could be detected.
            // 2. Whether the detected extension is in our allowedTypes object.
            // 3. Whether the detected MIME type matches the expected MIME type.
            if (
                !detectedType ||
                !allowedTypes[detectedType.ext] ||
                allowedTypes[detectedType.ext] !== detectedType.mime
            ) {

                // Stop the request if any file is not a valid allowed image.
                return res.status(400).json({
                    message: "Only valid JPEG, PNG and WebP images are allowed."
                });
            }

            // Store the detected file information on this file object.
            // We use it later when creating the filename and uploading the image.
            file.detectedType = detectedType;
        }


        // Create an empty array to store the public URLs of uploaded images.
        const imageUrls = [];


        // UPLOAD THE VALIDATED IMAGES

        // Go through the files again, one by one.
        // All files have already passed the actual-content validation above.
        for (const file of req.files) {

            // Generate a unique filename using a random UUID.
            // Example: 550e8400-e29b-41d4-a716-446655440000.jpg
            const fileName = `${randomUUID()}.${file.detectedType.ext}`;

            // Put the image inside the products folder in the Supabase bucket.
            // Example: products/550e8400-e29b-41d4-a716-446655440000.jpg
            const filePath = `products/${fileName}`;


            // Upload the image to Supabase Storage.
            const { error } = await supabase.storage

                // Select the Supabase Storage bucket where the image will be saved.
                .from(bucket)

                // Upload the file using its storage path and binary image data.
                .upload(filePath, file.buffer, {

                    // Tell Supabase the actual MIME type of the image.
                    contentType: file.detectedType.mime,

                    // Tell storage/cache systems to cache the image for 3600 seconds.
                    // 3600 seconds equals one hour.
                    cacheControl: "3600",

                    // Do not overwrite an existing file with the same path.
                    upsert: false
                });


            // If Supabase reports an upload error, throw it.
            // The catch block will handle the error and clean up previous uploads.
            if (error) {
                throw error;
            }


            // Remember the path of this successfully uploaded image.
            // This allows us to remove it if a later image upload fails.
            uploadedPaths.push(filePath);


            // Ask Supabase for the public URL of the uploaded image.
            const { data } = supabase.storage

                // Select the same bucket.
                .from(bucket)

                // Generate the public URL for the uploaded file.
                .getPublicUrl(filePath);


            // Add the public URL to our imageUrls array.
            // The frontend can use these URLs to display the images.
            imageUrls.push(data.publicUrl);
        }


        // If all images were uploaded successfully, return success.
        return res.status(200).json({
            message: "Images uploaded successfully.",

            // Send the public image URLs back to the frontend.
            images: imageUrls
        });


    } catch (error) {

        // Log the error in the backend terminal for debugging.
        console.error("Image upload error:", error);


        // REMOVE IMAGES THAT WERE ALREADY UPLOADED IF THE REQUEST FAILS

        // Check whether at least one image was successfully uploaded.
        if (uploadedPaths.length > 0) {

            // Remove all successfully uploaded files recorded in uploadedPaths.
            await supabase.storage

                // Select the bucket containing those files.
                .from(bucket)

                // Delete the files using their stored paths.
                .remove(uploadedPaths);
        }


        // Return a server error response to the frontend.
        return res.status(500).json({
            message: "Failed to upload images."
        });
    }
};