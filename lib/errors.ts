/** Thrown when the signed-in staff member lacks a permission. Message is safe to show. */
export class ForbiddenError extends Error {
  constructor(message = "You don't have permission to do that.") {
    super(message);
    this.name = 'ForbiddenError';
  }
}
