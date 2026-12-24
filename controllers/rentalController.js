// Import Mongoose.
// Mongoose helps our Node.js application communicate with MongoDB.
// We use it here for ObjectId validation and MongoDB transactions.
import mongoose from "mongoose";

// Import Node.js's built-in crypto module.
// We use it to generate random, difficult-to-guess rental reference IDs.
import crypto from "crypto";

// Import the Rental model.
// This model represents rental requests stored in MongoDB.
import Rental from "../models/rentalModel.js";

// Import the Product model.
// We need product information to check availability and calculate rental prices.
import Product from "../models/productModel.js";

// Import the User model.
// We need to check the renter's and lender's account information.
import User from "../models/userModel.js";


// These rental statuses mean that the product's time period is reserved.
//
// For example, if a product has a pending request from 10 AM to 2 PM,
// another renter should not be able to request the same product
// for an overlapping period.
//
// "pending" is included because a request still waiting for the lender
// also temporarily reserves the requested time period.
const BLOCKING_STATUSES = [
    "pending",
    "accepted",
    "confirmed",
    "ongoing",
];


// HELPER FUNCTION: GET USER ID
// This function tries to obtain the user's ID from the authenticated user object.
//
// Depending on how the user object was created, the ID might be stored as:
// user.id
// or
// user._id
//
// The function supports both formats.
function getUserId(user) {

    // Optional chaining (?.) prevents an error if user is null or undefined.
    //
    // First, try user.id.
    // If user.id is missing or falsy, use user._id instead.
    return user?.id || user?._id;
}


// HELPER FUNCTION: GENERATE PUBLIC RENTAL ID
// MongoDB already creates an internal _id for every document.
// However, we also want a readable rental reference for MMTP users.
//
// Example:
// MMTP-R-7A91B2C4D8
function generateRentalId() {

    // Generate 5 random bytes.
    // Convert those bytes into hexadecimal text.
    // Convert the hexadecimal letters to uppercase.
    //
    // The "MMTP-R-" prefix identifies this as an MMTP rental reference.
    return `MMTP-R-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}


// HELPER FUNCTION: CHECK MONGODB OBJECTID
// MongoDB document IDs normally use ObjectId values.
//
// This function checks whether a supplied value can be treated
// as a valid MongoDB ObjectId.
function isValidObjectId(value) {

    // Returns true if the value is a valid ObjectId format.
    // Otherwise, returns false.
    return mongoose.Types.ObjectId.isValid(value);
}


// HELPER FUNCTION: CONVERT INPUT INTO A DATE
// Dates received from the frontend normally arrive as strings.
//
// Example:
// "2027-01-10T10:00:00.000Z"
//
// We convert the value into a JavaScript Date object.
function parseDate(value) {

    // Try to create a Date object from the supplied value.
    const date = new Date(value);

    // date.getTime() returns the date as milliseconds.
    // If the date is invalid, getTime() returns NaN.
    //
    // Number.isNaN() checks whether that result is NaN.
    if (Number.isNaN(date.getTime())) {

        // Return null to indicate that the supplied date is invalid.
        return null;
    }

    // Return the valid Date object.
    return date;
}


// HELPER FUNCTION: ROUND MONEY
// JavaScript floating-point calculations can sometimes produce
// unwanted decimal results.
//
// Example:
// 0.1 + 0.2 can produce 0.30000000000000004.
//
// This helper rounds a number to two decimal places.
function roundMoney(value) {

    // Number.EPSILON helps reduce certain floating-point rounding issues.
    //
    // Multiply by 100 to move two decimal places to the left.
    // Math.round() rounds the number to the nearest integer.
    // Divide by 100 to move the decimal point back.
    return Math.round((value + Number.EPSILON) * 100) / 100;
}


// HELPER FUNCTION: CALCULATE RENTAL DURATION AND PRICE
// This function calculates the rental duration and the amount
// that the renter needs to pay.
//
// It uses the product's prices stored in the database.
// We do not trust a rental price sent by the frontend.
//
// Parameters:
// product   = the product document from MongoDB
// rentalType = "hourly" or "daily"
// startAt   = requested rental start date
// endAt     = requested rental end date
function calculatePricing(product, rentalType, startAt, endAt) {

    // getTime() converts each Date into milliseconds.
    // Subtracting the start time from the end time gives
    // the total rental duration in milliseconds.
    const differenceInMilliseconds =
        endAt.getTime() - startAt.getTime();

    // One hour contains 60 minutes.
    // One minute contains 60 seconds.
    // One second contains 1000 milliseconds.
    //
    // Therefore:
    // 60 * 60 * 1000 = 3,600,000 milliseconds.
    const ONE_HOUR = 60 * 60 * 1000;

    // One day contains 24 hours.
    // Multiply the number of milliseconds in an hour by 24.
    const ONE_DAY = 24 * ONE_HOUR;

    // These variables will receive their values
    // after we identify the rental type.
    let duration;
    let durationUnit;
    let rate;


    // HOURLY RENTAL
    // Run this block when the renter selects hourly rental.
    if (rentalType === "hourly") {

        // Check whether the product has a valid hourly price.
        //
        // null means no value.
        // undefined means the property does not have a value.
        // <= 0 means the price is zero or negative.
        //
        // A product without a positive hourly price cannot
        // be rented using the hourly option.
        if (
            product.pricePerHour === null ||
            product.pricePerHour === undefined ||
            product.pricePerHour <= 0
        ) {

            // Return an error object.
            // The controller checks this object later.
            return {
                error: "This product is not available for hourly rentals.",
            };
        }

        // Divide the total rental milliseconds by one hour.
        //
        // Math.ceil() rounds UP to the next whole number.
        //
        // Example:
        // 1.2 hours becomes 2 hours.
        // 2.0 hours remains 2 hours.
        //
        // This means even a partial hour is charged as a full hour.
        duration = Math.ceil(
            differenceInMilliseconds / ONE_HOUR
        );

        // Store the unit so the rental record clearly says "hours".
        durationUnit = "hours";

        // Use the product's hourly price as the rate.
        rate = product.pricePerHour;
    }


    // DAILY RENTAL
    // Run this block when the renter selects daily rental.
    else if (rentalType === "daily") {

        // Divide the rental milliseconds by one day.
        // Math.ceil() charges partial days as complete days.
        //
        // Example:
        // 1.2 days becomes 2 days.
        // 2.0 days remains 2 days.
        duration = Math.ceil(
            differenceInMilliseconds / ONE_DAY
        );

        // Store the unit as "days".
        durationUnit = "days";

        // Use the product's daily price.
        rate = product.pricePerDay;
    }


    // INVALID RENTAL TYPE
    // If the value is neither "hourly" nor "daily",
    // return an error instead of calculating a price.
    else {
        return {
            error: "Rental type must be hourly or daily.",
        };
    }


    // Calculate the rental charge.
    //
    // Example:
    // Rate = LKR 500
    // Duration = 3 hours
    // Subtotal = 500 * 3 = LKR 1500
    //
    // roundMoney() keeps the result to two decimal places.
    const rentalSubtotal = roundMoney(rate * duration);


    // Get the product's deposit.
    //
    // If product.deposit is missing or falsy, use 0.
    // The deposit is stored separately from the rental charge.
    const deposit = roundMoney(product.deposit || 0);


    // Add the rental subtotal and deposit.
    // This is the total amount before any future payment fees.
    const totalAmount = roundMoney(
        rentalSubtotal + deposit
    );


    // Return all calculated pricing information.
    // The controller will use these values when creating the rental.
    return {
        duration,
        durationUnit,
        rate,
        rentalSubtotal,
        deposit,
        totalAmount,
    };
}


// HELPER FUNCTION: FIND A RENTAL
// A rental can be identified in two ways:
//
// 1. Public MMTP rental ID: MMTP-R-XXXXXXXXXX
// 2. MongoDB document ID: an ObjectId
//
// This helper supports both formats.
//
// session is optional. If a MongoDB transaction session is supplied,
// the query will run as part of that transaction.
async function findRentalById(rentalId, session = null) {

    // We will store the MongoDB query in this variable.
    let query;


    // CHECK FOR PUBLIC RENTAL ID
    // Make sure the value is a string and starts with "MMTP-R-".
    if (
        typeof rentalId === "string" &&
        rentalId.startsWith("MMTP-R-")
    ) {

        // Search for a rental using its public rentalId field.
        query = Rental.findOne({
            rentalId,
        });
    }


    // CHECK FOR MONGODB OBJECTID
    // If it is not a public ID, check whether it is a valid ObjectId.
    else if (isValidObjectId(rentalId)) {

        // Search using MongoDB's internal document ID.
        query = Rental.findById(rentalId);
    }


    // INVALID ID
    // If neither ID format is valid, there is no reason to query MongoDB.
    else {
        return null;
    }


    // TRANSACTION SESSION
    // If a session was supplied, attach it to the query.
    //
    // This makes the query part of the same MongoDB transaction.
    if (session) {
        query = query.session(session);
    }


    // Return the query.
    // Because this is an async function, the caller can use await.
    return query;
}


// HELPER FUNCTION: CHECK WHO CAN VIEW A RENTAL
// A rental contains private information.
// Therefore, not every logged-in user should be able to view it.
//
// The allowed users are:
// - The renter who created the request.
// - The lender who owns the product.
// - An admin.
function canViewRental(rental, userId, role) {

    // Convert the renter's MongoDB ObjectId into a string.
    const renterId = rental.renter.toString();

    // Convert the lender's MongoDB ObjectId into a string.
    const lenderId = rental.lender.toString();

    // Return true if at least one of these conditions is true:
    //
    // 1. The current user is an admin.
    // 2. The current user is the renter.
    // 3. The current user is the lender.
    //
    // Otherwise, return false.
    return (
        role === "admin" ||
        renterId === userId.toString() ||
        lenderId === userId.toString()
    );
}


// ======================================================
// CREATE RENTAL REQUEST
// POST /api/rentals/request
// ======================================================
//
// This controller receives a rental request from a renter.
//
// It checks the renter, product, lender, dates, availability
// and price before creating a new rental document.
//
// A successful request is initially saved with status "pending".
// ======================================================

export async function createRentalRequest(req, res) {

    // We declare the session outside the try block.
    // This allows the finally block to access it and close it.
    let session;

    try {

        // Get the authenticated user's ID.
        const renterId = getUserId(req.user);


        // AUTHENTICATION CHECK
        // If there is no user ID, the request is not authenticated.
        if (!renterId) {
            return res.status(401).json({
                message: "Please log in to request a rental.",
            });
        }


        // ROLE CHECK
        // Only accounts with the "renter" role can create rental requests.
        if (req.user.role !== "renter") {
            return res.status(403).json({
                message: "Only renter accounts can create rental requests.",
            });
        }


        // READ FRONTEND INPUT
        // req.body contains the data sent by the frontend.
        //
        // We only extract the fields that this controller needs.
        // We do not accept the renter ID, lender ID, price or status
        // from the frontend.
        const {
            productId,
            rentalType,
            startAt,
            endAt,
            renterNote,
        } = req.body;


        // REQUIRED FIELD VALIDATION
        // All four fields are required to create a rental request.
        if (
            !productId ||
            !rentalType ||
            !startAt ||
            !endAt
        ) {
            return res.status(400).json({
                message:
                    "Product ID, rental type, start date and end date are required.",
            });
        }


        // PRODUCT ID TYPE VALIDATION
        // The product ID must be a string.
        if (typeof productId !== "string") {
            return res.status(400).json({
                message: "Invalid product ID.",
            });
        }


        // RENTAL TYPE VALIDATION
        // Only "hourly" and "daily" are accepted.
        if (!["hourly", "daily"].includes(rentalType)) {
            return res.status(400).json({
                message: "Rental type must be hourly or daily.",
            });
        }


        // RENTER NOTE TYPE VALIDATION
        // The note is optional.
        // If the frontend supplies it, it must be a string.
        if (
            renterNote !== undefined &&
            typeof renterNote !== "string"
        ) {
            return res.status(400).json({
                message: "Renter note must be a text value.",
            });
        }


        // RENTER NOTE LENGTH VALIDATION
        // trim() removes spaces at the beginning and end.
        // We do not allow a note longer than 2000 characters.
        if (
            typeof renterNote === "string" &&
            renterNote.trim().length > 2000
        ) {
            return res.status(400).json({
                message: "Renter note cannot exceed 2000 characters.",
            });
        }


        // CONVERT FRONTEND DATES INTO DATE OBJECTS
        const rentalStart = parseDate(startAt);
        const rentalEnd = parseDate(endAt);


        // DATE VALIDATION
        // If either date is invalid, stop the request.
        if (!rentalStart || !rentalEnd) {
            return res.status(400).json({
                message: "Please provide valid rental dates.",
            });
        }


        // FUTURE START DATE VALIDATION
        // The rental must start after the current time.
        //
        // new Date() represents the current date and time.
        if (rentalStart <= new Date()) {
            return res.status(400).json({
                message: "Rental start time must be in the future.",
            });
        }


        // END DATE VALIDATION
        // The ending time must be later than the starting time.
        if (rentalEnd <= rentalStart) {
            return res.status(400).json({
                message: "Rental end time must be after the start time.",
            });
        }


        // MAXIMUM RENTAL DURATION
        // One day = 24 hours.
        // One hour = 60 minutes.
        // One minute = 60 seconds.
        // One second = 1000 milliseconds.
        //
        // 90 * 24 * 60 * 60 * 1000 = 90 days in milliseconds.
        //
        // This foundation limits a single rental to 90 days.
        const maximumRentalDuration =
            90 * 24 * 60 * 60 * 1000;


        // Compare the requested rental duration with the 90-day limit.
        if (
            rentalEnd.getTime() - rentalStart.getTime() >
            maximumRentalDuration
        ) {
            return res.status(400).json({
                message: "Rental duration cannot exceed 90 days.",
            });
        }


        // PRODUCT REFERENCE VALIDATION
        // MMTP supports public product IDs and MongoDB ObjectIds.
        //
        // Example public ID:
        // MMTP-P-XXXXXXXX
        //
        // The exact public ID format is determined by the product model.
        const isPublicProductId =
            productId.startsWith("MMTP-");

        // Check whether the supplied value is a MongoDB ObjectId.
        const isMongoProductId =
            isValidObjectId(productId);


        // If neither format is valid, reject the request.
        if (!isPublicProductId && !isMongoProductId) {
            return res.status(400).json({
                message: "Invalid product reference.",
            });
        }


        // START MONGODB TRANSACTION
        // A transaction allows multiple database operations
        // to succeed or fail together.
        //
        // For example, if we update the product's booking revision
        // but cannot create the rental, MongoDB can roll back
        // the transaction instead of keeping only part of the work.
        session = await mongoose.startSession();


        // This variable will hold the rental document after
        // the transaction has successfully created it.
        let createdRental = null;


        // Run the database operations inside a transaction.
        await session.withTransaction(
            async () => {

                // FIND RENTER
                // Find the user who is making the rental request.
                //
                // session(session) attaches this query to our transaction.
                const renter = await User.findById(renterId)
                    .session(session);


                // RENTER EXISTENCE CHECK
                if (!renter) {
                    throw new Error("RENTER_NOT_FOUND");
                }


                // BLOCKED RENTER CHECK
                // Blocked accounts must not be able to create rentals.
                if (renter.isBlocked) {
                    throw new Error("RENTER_BLOCKED");
                }


                // EMAIL VERIFICATION CHECK
                // The renter must have a verified email address.
                if (!renter.isEmailVerified) {
                    throw new Error("EMAIL_NOT_VERIFIED");
                }


                // FIND PRODUCT
                // Decide how to search for the product.
                //
                // If the supplied ID is a public ID, search productId.
                // Otherwise, search MongoDB's internal _id.
                const productQuery = isPublicProductId
                    ? Product.findOne({
                        productId,
                    })
                    : Product.findById(productId);


                // Execute the product query inside the transaction.
                const product = await productQuery.session(session);


                // PRODUCT EXISTENCE CHECK
                if (!product) {
                    throw new Error("PRODUCT_NOT_FOUND");
                }


                // DELETED PRODUCT CHECK
                // Deleted products must not be rented.
                if (product.isDeleted) {
                    throw new Error("PRODUCT_DELETED");
                }


                // PRODUCT APPROVAL CHECK
                // Only products approved by the admin can be rented.
                if (product.approvalStatus !== "approved") {
                    throw new Error("PRODUCT_NOT_APPROVED");
                }


                // PRODUCT AVAILABILITY CHECK
                // The product must be marked as available.
                if (!product.isAvailable) {
                    throw new Error("PRODUCT_UNAVAILABLE");
                }


                // PREVENT RENTING YOUR OWN PRODUCT
                // A renter cannot request their own listed product.
                //
                // toString() converts both IDs into comparable strings.
                if (
                    product.owner.toString() === renterId.toString()
                ) {
                    throw new Error("OWN_PRODUCT");
                }


                // FIND LENDER
                // The product's owner is the lender.
                // Find that owner in the User collection.
                const lender = await User.findById(product.owner)
                    .session(session);


                // LENDER EXISTENCE CHECK
                if (!lender) {
                    throw new Error("LENDER_NOT_FOUND");
                }


                // BLOCKED LENDER CHECK
                // A product belonging to a blocked lender
                // must not receive new rental requests.
                if (lender.isBlocked) {
                    throw new Error("LENDER_BLOCKED");
                }


                // PRODUCT AVAILABILITY START DATE
                // If the product has an availability start date,
                // the requested rental must not begin before it.
                //
                // ?. is optional chaining.
                // It prevents an error if product.availability is missing.
                if (
                    product.availability?.startDate &&
                    rentalStart < product.availability.startDate
                ) {
                    throw new Error("BEFORE_PRODUCT_AVAILABILITY");
                }


                // PRODUCT AVAILABILITY END DATE
                // If the product has an availability end date,
                // the requested rental must finish on or before it.
                if (
                    product.availability?.endDate &&
                    rentalEnd > product.availability.endDate
                ) {
                    throw new Error("AFTER_PRODUCT_AVAILABILITY");
                }


                // UPDATE BOOKING REVISION
                // Increase the product's bookingRevision value by 1.
                //
                // $inc is a MongoDB update operator that increments
                // a numeric field.
                //
                // This writes to the product document inside the transaction.
                // Concurrent rental transactions for the same product
                // can then encounter a write conflict instead of silently
                // proceeding as if no other transaction touched the product.
                const revisionUpdate =
                    await Product.updateOne(
                        {
                            // Only update this exact product.
                            _id: product._id,

                            // The product must still be approved.
                            approvalStatus: "approved",

                            // The product must still be available.
                            isAvailable: true,

                            // The product must still not be deleted.
                            isDeleted: false,
                        },
                        {
                            // Increase bookingRevision by one.
                            $inc: {
                                bookingRevision: 1,
                            },
                        },
                        {
                            // Perform this update inside the transaction.
                            session,
                        }
                    );


                // CHECK WHETHER THE PRODUCT WAS UPDATED
                // modifiedCount should be 1 if one document was changed.
                //
                // If it is not 1, the product may have changed
                // or may no longer satisfy the update conditions.
                if (revisionUpdate.modifiedCount !== 1) {
                    throw new Error("PRODUCT_CHANGED");
                }


                // CHECK FOR OVERLAPPING RENTAL REQUESTS
                // Search for an existing rental for the same product.
                //
                // BLOCKING_STATUSES includes pending, accepted,
                // confirmed and ongoing.
                //
                // A pending request also blocks overlapping dates.
                const overlappingRental =
                    await Rental.findOne({

                        // Only check rentals for this product.
                        product: product._id,

                        // Only consider statuses that reserve availability.
                        status: {
                            $in: BLOCKING_STATUSES,
                        },

                        // Existing rental must start before
                        // the new request ends.
                        startAt: {
                            $lt: rentalEnd,
                        },

                        // Existing rental must end after
                        // the new request starts.
                        endAt: {
                            $gt: rentalStart,
                        },
                    }).session(session);


                // If a matching rental exists, the requested time
                // overlaps with an already reserved period.
                if (overlappingRental) {
                    throw new Error("DATES_UNAVAILABLE");
                }


                // CALCULATE PRICE ON THE BACKEND
                // The frontend does not decide the final price.
                // We use the product's database values and the requested dates.
                const pricing = calculatePricing(
                    product,
                    rentalType,
                    rentalStart,
                    rentalEnd
                );


                // If the pricing helper returned an error,
                // stop the transaction.
                if (pricing.error) {
                    throw new Error("INVALID_PRICING");
                }


                // GENERATE PUBLIC RENTAL ID
                // This is the human-readable reference shown to users.
                const rentalId = generateRentalId();


                // CREATE RENTAL DOCUMENT
                // Build a new Rental model document.
                // It has not yet been saved to MongoDB.
                const rental = new Rental({

                    // Public rental reference.
                    rentalId,

                    // The renter who submitted the request.
                    renter: renter._id,

                    // The product being rented.
                    product: product._id,

                    // The owner of the product.
                    lender: lender._id,


                    // PRODUCT SNAPSHOT
                    // Save important product details as they were
                    // when the renter submitted the request.
                    //
                    // This helps preserve rental history even if
                    // the product's title, image or other details change later.
                    productSnapshot: {

                        // Product's public ID at request time.
                        productId: product.productId,

                        // Product title at request time.
                        title: product.title,

                        // Use the first product image.
                        // If there is no first image, save an empty string.
                        image:
                            product.images?.[0] || "",

                        // Product category at request time.
                        category: product.category,

                        // Product condition at request time.
                        condition: product.condition,
                    },


                    // Store whether the renter selected hourly or daily.
                    rentalType,

                    // Store the validated start date.
                    startAt: rentalStart,

                    // Store the validated end date.
                    endAt: rentalEnd,

                    // Store the calculated number of hours or days.
                    duration: pricing.duration,

                    // Store whether the duration is measured in hours or days.
                    durationUnit: pricing.durationUnit,


                    // PRICING SNAPSHOT
                    // Save the calculated price values in the rental document.
                    pricing: {

                        // Price per hour or per day.
                        rate: pricing.rate,

                        // Total rental charge without the deposit.
                        rentalSubtotal: pricing.rentalSubtotal,

                        // Product deposit.
                        deposit: pricing.deposit,

                        // Rental subtotal plus deposit.
                        totalAmount: pricing.totalAmount,

                        // Currency used by this MMTP implementation.
                        currency: "LKR",
                    },


                    // Save the renter's note.
                    // If the note is missing or empty, save an empty string.
                    // trim() removes leading and trailing spaces.
                    renterNote:
                        renterNote?.trim() || "",


                    // Every newly created request begins as pending.
                    status: "pending",


                    // INITIAL RENTAL HISTORY
                    // Save an audit record showing that the renter
                    // created the rental request.
                    history: [
                        {
                            // The action that happened.
                            action: "rental-request-created",

                            // The user who performed the action.
                            actor: renter._id,

                            // A readable explanation of the action.
                            note: "Renter submitted a rental request.",

                            // There was no previous status.
                            fromStatus: null,

                            // The new status is pending.
                            toStatus: "pending",

                            // Record when the action happened.
                            at: new Date(),
                        },
                    ],
                });


                // SAVE RENTAL
                // Save the new rental document inside the transaction.
                //
                // If the transaction fails, this save is rolled back
                // along with the other transaction operations.
                await rental.save({
                    session,
                });


                // KEEP THE CREATED DOCUMENT
                // Store the rental document in the outer variable.
                // After the transaction finishes successfully,
                // we can send it back in the HTTP response.
                createdRental = rental;
            },


            // TRANSACTION OPTIONS
            {
                // Send reads to the primary MongoDB replica-set member.
                readPreference: "primary",

                // Use snapshot read concern.
                // This gives the transaction a consistent view of data.
                readConcern: {
                    level: "snapshot",
                },

                // Ask MongoDB to acknowledge writes from a majority
                // of replica-set members.
                writeConcern: {
                    w: "majority",
                },
            }
        );


        // SUCCESS RESPONSE
        // This code runs after the transaction completes successfully.
        return res.status(201).json({

            // A readable success message.
            message: "Rental request created successfully.",

            // Return the created rental document.
            rental: createdRental,
        });

    } catch (error) {

        // EXPECTED BUSINESS ERRORS
        // These are errors that we deliberately throw in the controller.
        //
        // Each error code maps to:
        // [HTTP status code, message for the frontend]
        const errorMessages = {

            RENTER_NOT_FOUND: [
                404,
                "Renter account was not found.",
            ],

            RENTER_BLOCKED: [
                403,
                "Your account is blocked.",
            ],

            EMAIL_NOT_VERIFIED: [
                403,
                "Please verify your email before requesting rentals.",
            ],

            PRODUCT_NOT_FOUND: [
                404,
                "Product was not found.",
            ],

            PRODUCT_DELETED: [
                404,
                "This product is no longer available.",
            ],

            PRODUCT_NOT_APPROVED: [
                400,
                "This product has not been approved for rental.",
            ],

            PRODUCT_UNAVAILABLE: [
                400,
                "This product is currently unavailable.",
            ],

            OWN_PRODUCT: [
                400,
                "You cannot rent your own product.",
            ],

            LENDER_NOT_FOUND: [
                404,
                "Product lender was not found.",
            ],

            LENDER_BLOCKED: [
                403,
                "This lender account is currently unavailable.",
            ],

            BEFORE_PRODUCT_AVAILABILITY: [
                400,
                "Rental start date is outside the product availability period.",
            ],

            AFTER_PRODUCT_AVAILABILITY: [
                400,
                "Rental end date is outside the product availability period.",
            ],

            PRODUCT_CHANGED: [
                409,
                "Product availability changed. Please try again.",
            ],

            DATES_UNAVAILABLE: [
                409,
                "The product is already requested or booked for these dates.",
            ],

            INVALID_PRICING: [
                400,
                "This product does not support the selected rental type.",
            ],
        };


        // CHECK WHETHER THIS IS A KNOWN BUSINESS ERROR
        // error.message contains the message passed to new Error(...).
        //
        // For example:
        // throw new Error("PRODUCT_NOT_FOUND")
        //
        // The object lookup finds the matching response information.
        if (errorMessages[error.message]) {

            // Destructure the two values from the matching array.
            // First value = HTTP status.
            // Second value = message to send to the frontend.
            const [status, message] =
                errorMessages[error.message];


            // Send the correct status and readable message.
            return res.status(status).json({
                message,
            });
        }


        // LOG UNEXPECTED ERRORS
        // If the error is not one of our known business errors,
        // print the full error in the backend terminal.
        //
        // We do not send this full error to the frontend.
        console.error(
            "Create rental request error:",
            error
        );


        // DUPLICATE KEY ERROR
        // MongoDB error code 11000 normally means a unique index
        // rejected a duplicate value.
        //
        // For example, the generated rentalId might already exist.
        if (error.code === 11000) {
            return res.status(409).json({
                message:
                    "Rental reference conflict. Please try again.",
            });
        }


        // TRANSACTION SUPPORT ERROR
        // MongoDB transactions require a supported deployment,
        // such as a replica set.
        //
        // These checks look for common transaction configuration errors.
        if (
            error.message?.includes("Transaction numbers are only allowed") ||
            error.message?.includes("replica set")
        ) {
            return res.status(500).json({
                message:
                    "MongoDB transactions are not available. Please verify your Atlas connection.",
            });
        }


        // GENERAL SERVER ERROR
        // For any other unexpected problem, send a generic message.
        // This avoids exposing internal server details to the frontend.
        return res.status(500).json({
            message:
                "Unable to create rental request. Please try again.",
        });

    } finally {

        // ALWAYS CLOSE THE MONGODB SESSION
        // The finally block runs whether the try block succeeds or fails.
        //
        // If a session was successfully created, end it to release resources.
        if (session) {
            await session.endSession();
        }
    }
}


// ======================================================
// GET MY RENTALS
// GET /api/rentals/my
// ======================================================
//
// This controller returns the rental history belonging to the
// currently authenticated renter.
//
// It supports pagination and an optional status filter.
// ======================================================

export async function getMyRentals(req, res) {

    try {

        // Get the current user's ID.
        const userId = getUserId(req.user);


        // AUTHENTICATION CHECK
        if (!userId) {
            return res.status(401).json({
                message: "Authentication required.",
            });
        }


        // ROLE CHECK
        // This endpoint is designed for renter accounts only.
        if (req.user.role !== "renter") {
            return res.status(403).json({
                message: "Only renters can view their rental history.",
            });
        }


        // PAGINATION: PAGE NUMBER
        // req.query contains URL query parameters.
        //
        // Example:
        // /api/rentals/my?page=2
        //
        // parseInt(..., 10) converts the value into a base-10 integer.
        // If the value is invalid or missing, use page 1.
        // Math.max(1, ...) prevents page numbers below 1.
        const page = Math.max(
            1,
            parseInt(req.query.page, 10) || 1
        );


        // PAGINATION: ITEMS PER PAGE
        // Example:
        // /api/rentals/my?limit=20
        //
        // Default limit is 10.
        // Minimum limit is 1.
        // Maximum limit is 50.
        //
        // This prevents a user from requesting an unlimited
        // number of rental records in one request.
        const limit = Math.min(
            50,
            Math.max(
                1,
                parseInt(req.query.limit, 10) || 10
            )
        );


        // CALCULATE HOW MANY DOCUMENTS TO SKIP
        // Page 1 skips 0 documents.
        // Page 2 skips the first "limit" documents.
        // Page 3 skips the first 2 * "limit" documents.
        const skip = (page - 1) * limit;


        // ALLOWED RENTAL STATUSES
        // The frontend may request rentals filtered by one of these statuses.
        // We validate the status before adding it to the MongoDB query.
        const allowedStatuses = [
            "pending",
            "accepted",
            "confirmed",
            "ongoing",
            "returned",
            "completed",
            "rejected",
            "cancelled",
            "expired",
            "disputed",
        ];


        // BASE DATABASE QUERY
        // Only retrieve rentals where the renter field
        // matches the currently authenticated user's ID.
        const query = {
            renter: userId,
        };


        // OPTIONAL STATUS FILTER
        // If the URL contains a status parameter, validate it.
        if (req.query.status) {

            // Reject status values that are not in the allowed list.
            if (
                !allowedStatuses.includes(req.query.status)
            ) {
                return res.status(400).json({
                    message: "Invalid rental status filter.",
                });
            }

            // Add the validated status to the database query.
            query.status = req.query.status;
        }


        // FETCH RENTALS AND TOTAL COUNT
        // Promise.all() runs both database operations concurrently.
        //
        // First operation: retrieve the current page of rental records.
        // Second operation: count all records matching the query.
        const [rentals, total] = await Promise.all([

            // FIND MATCHING RENTALS
            Rental.find(query)

                // Replace the lender ObjectId with selected lender details.
                // Only firstName, lastName and image are included.
                .populate(
                    "lender",
                    "firstName lastName image"
                )

                // Replace the product ObjectId with selected product details.
                // Only the requested product fields are included.
                .populate(
                    "product",
                    "productId title images category location"
                )

                // Show the newest rental records first.
                .sort({
                    createdAt: -1,
                })

                // Skip records from previous pages.
                .skip(skip)

                // Limit the number of records returned.
                .limit(limit)

                // Return plain JavaScript objects instead of full Mongoose documents.
                .lean(),


            // COUNT ALL MATCHING RENTALS
            // This count is used to calculate pagination information.
            Rental.countDocuments(query),
        ]);


        // SUCCESS RESPONSE
        return res.status(200).json({

            // Rental records for the requested page.
            rentals,

            // Pagination information for the frontend.
            pagination: {

                // Current page number.
                page,

                // Number of records requested per page.
                limit,

                // Total number of matching rental records.
                total,

                // Number of pages needed to display all matching records.
                totalPages: Math.ceil(total / limit),
            },
        });

    } catch (error) {

        // Log unexpected errors in the backend terminal.
        console.error(
            "Get renter rentals error:",
            error
        );

        // Send a generic error response.
        return res.status(500).json({
            message: "Unable to retrieve rental history.",
        });
    }
}


// ======================================================
// GET RENTAL DETAILS
// GET /api/rentals/:rentalId
// ======================================================
//
// This controller returns one rental's details.
//
// The rental can be viewed by:
// - The renter who created it.
// - The lender who owns the product.
// - An admin.
// ======================================================

export async function getRentalDetails(req, res) {

    try {

        // Get the current authenticated user's ID.
        const userId = getUserId(req.user);


        // AUTHENTICATION CHECK
        if (!userId) {
            return res.status(401).json({
                message: "Authentication required.",
            });
        }


        // FIND RENTAL
        // req.params.rentalId comes from the URL.
        //
        // Example:
        // GET /api/rentals/MMTP-R-7A91B2C4D8
        //
        // findRentalById() supports either the public rental ID
        // or MongoDB's internal document ID.
        const rental = await findRentalById(
            req.params.rentalId
        );


        // RENTAL EXISTENCE CHECK
        if (!rental) {
            return res.status(404).json({
                message: "Rental was not found.",
            });
        }


        // ACCESS CONTROL
        // Confirm that the current user is the renter, lender or admin.
        //
        // If the helper returns false, deny access.
        if (
            !canViewRental(
                rental,
                userId,
                req.user.role
            )
        ) {
            return res.status(403).json({
                message:
                    "You are not allowed to view this rental.",
            });
        }


        // POPULATE RELATED DOCUMENTS
        // The rental document stores ObjectId references
        // for the renter, lender and product.
        //
        // populate() replaces those references with actual
        // selected information from the related collections.
        await rental.populate([

            // Include selected renter information.
            {
                path: "renter",
                select: "firstName lastName email image",
            },

            // Include selected lender information.
            {
                path: "lender",
                select: "firstName lastName email image",
            },

            // Include selected product information.
            {
                path: "product",
                select: "productId title images category location",
            },
        ]);


        // SUCCESS RESPONSE
        return res.status(200).json({
            rental,
        });

    } catch (error) {

        // Log unexpected errors for debugging.
        console.error(
            "Get rental details error:",
            error
        );

        // Send a generic error message.
        return res.status(500).json({
            message: "Unable to retrieve rental details.",
        });
    }
}


// ======================================================
// CANCEL RENTAL REQUEST
// PATCH /api/rentals/:rentalId/cancel
// ======================================================
//
// This controller allows the renter to cancel their own
// rental request, but only while its status is "pending".
//
// It also saves the cancellation details and audit history.
// ======================================================

export async function cancelRentalRequest(req, res) {

    try {

        // Get the current authenticated user's ID.
        const userId = getUserId(req.user);


        // AUTHENTICATION CHECK
        if (!userId) {
            return res.status(401).json({
                message: "Authentication required.",
            });
        }


        // ROLE CHECK
        // Only renters can use this cancellation endpoint.
        if (req.user.role !== "renter") {
            return res.status(403).json({
                message: "Only renters can cancel their requests.",
            });
        }


        // READ CANCELLATION REASON
        // The reason is optional.
        // If the frontend does not send a reason, use an empty string.
        const reason = req.body.reason || "";


        // REASON TYPE VALIDATION
        // The cancellation reason must be a string.
        if (typeof reason !== "string") {
            return res.status(400).json({
                message: "Cancellation reason must be text.",
            });
        }


        // REASON LENGTH VALIDATION
        // Remove leading/trailing spaces and check the length.
        // Do not allow more than 2000 characters.
        if (reason.trim().length > 2000) {
            return res.status(400).json({
                message:
                    "Cancellation reason cannot exceed 2000 characters.",
            });
        }


        // FIND RENTAL
        // Use the ID supplied in the URL.
        const rental = await findRentalById(
            req.params.rentalId
        );


        // RENTAL EXISTENCE CHECK
        if (!rental) {
            return res.status(404).json({
                message: "Rental was not found.",
            });
        }


        // OWNERSHIP CHECK
        // The renter can cancel only their own rental request.
        //
        // Even if another renter knows the rental ID,
        // they cannot cancel someone else's request.
        if (
            rental.renter.toString() !== userId.toString()
        ) {
            return res.status(403).json({
                message:
                    "You are not allowed to cancel this rental.",
            });
        }


        // STATUS CHECK
        // In this current stage, only pending requests can be cancelled.
        //
        // Accepted, confirmed, ongoing or completed rentals
        // cannot be cancelled through this endpoint.
        if (rental.status !== "pending") {
            return res.status(400).json({
                message:
                    "Only pending rental requests can be cancelled at this stage.",
            });
        }


        // SAVE THE PREVIOUS STATUS
        // We need the old status for the audit history.
        const previousStatus = rental.status;


        // CHANGE RENTAL STATUS
        // The request is no longer waiting for the lender.
        rental.status = "cancelled";


        // SAVE CANCELLATION INFORMATION
        // Store who cancelled the request, why and when.
        rental.cancellation = {
            cancelledBy: userId,
            reason: reason.trim(),
            cancelledAt: new Date(),
        };


        // ADD AUDIT HISTORY
        // Push a new history entry into the rental's history array.
        //
        // This records what happened and who performed the action.
        rental.history.push({

            // Identify the action.
            action: "rental-request-cancelled",

            // Identify the user who cancelled it.
            actor: userId,

            // If the renter did not provide a reason,
            // use a default explanation.
            note: reason.trim() || "Renter cancelled the request.",

            // Previous status before cancellation.
            fromStatus: previousStatus,

            // New status after cancellation.
            toStatus: "cancelled",

            // Time of cancellation.
            at: new Date(),
        });


        // SAVE UPDATED RENTAL
        // Persist the new status, cancellation information
        // and history entry in MongoDB.
        await rental.save();


        // SUCCESS RESPONSE
        return res.status(200).json({

            // Success message.
            message: "Rental request cancelled successfully.",

            // Return the updated rental document.
            rental,
        });

    } catch (error) {

        // Log unexpected errors in the backend terminal.
        console.error(
            "Cancel rental request error:",
            error
        );

        // Send a generic error response.
        return res.status(500).json({
            message: "Unable to cancel rental request.",
        });
    }
}