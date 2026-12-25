// This function checks whether a password follows MMTP's password rules.

// "export" allows other files to import and use this function.
// "const" declares a variable that cannot be reassigned.
// "validatePassword" is the name of our function.
// "(password)" means this function receives a password as an input.
// "=>" is the arrow-function syntax used to define the function.
export const validatePassword = (password) => {

  // Create an empty array to store password validation errors.
  // If the password fails a rule, we add a message to this array.
  const errors = [];

  // RULE 1: Check whether a password was provided and has at least 8 characters.
  // "!password" checks whether the value is missing or empty.
  // "||" means OR.
  // "password.length < 8" checks whether the password has fewer than 8 characters.
  // If either condition is true, add an error message to the errors array.
  if (!password || password.length < 8) {
    errors.push("at least 8 characters");
  }

  // RULE 2: Check whether the password contains at least one lowercase letter.
  // "[a-z]" matches any lowercase English letter from a to z.
  // ".test(password)" checks whether that pattern exists in the password.
  // If no lowercase letter is found, add an error message.
  if (!/[a-z]/.test(password)) {
    errors.push("one lowercase letter");
  }

  // RULE 3: Check whether the password contains at least one uppercase letter.
  // "[A-Z]" matches any uppercase English letter from A to Z.
  // ".test(password)" checks whether an uppercase letter exists.
  // If no uppercase letter is found, add an error message.
  if (!/[A-Z]/.test(password)) {
    errors.push("one uppercase letter");
  }

  // RULE 4: Check whether the password contains at least one number.
  // "\d" matches a digit from 0 to 9.
  // ".test(password)" checks whether the password contains a digit.
  // If no number is found, add an error message.
  if (!/\d/.test(password)) {
    errors.push("one number");
  }

  // RULE 5: Check whether the password contains at least one special character.
  // "[^A-Za-z0-9]" matches a character that is NOT:
  // - An uppercase English letter (A-Z)
  // - A lowercase English letter (a-z)
  // - A number (0-9)
  // Examples include: @, #, $, !, %, &, *
  // If no such character is found, add an error message.
  if (!/[^A-Za-z0-9]/.test(password)) {
    errors.push("one special character (e.g. @ # $ !)");
  }

  // Return the errors array to the file that called this function.
  // If the array is empty, all five password rules passed.
  // If it contains messages, those are the rules the password failed.
  return errors;
};