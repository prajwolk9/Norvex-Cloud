// Pure shared upload limits; safe to import from both server and client code.
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ATTEMPT_FILES = 10;
export const MAX_ATTEMPT_BYTES = 25 * 1024 * 1024;
export const MAX_USER_FILE_BYTES = 100 * 1024 * 1024;
export const ATTEMPT_LIMIT_MESSAGE = 'Attachment limit reached for this attempt.';
export const USER_LIMIT_MESSAGE = 'Your attachment storage limit has been reached. Contact the coordinator.';
