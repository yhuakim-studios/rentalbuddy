/** Maps the structured exceptions raised by create_booking() to user-facing copy. */
export function describeBookingError(message: string): string {
  const [code, ...rest] = message.trim().split(':');

  switch (code) {
    case 'EMPTY_CART':
      return 'Your cart is empty.';
    case 'BUSINESS_NOT_CONFIGURED':
      return 'This store is not configured yet. Please contact the business.';
    case 'INVALID_DATE_RANGE':
      return 'The return date must be on or after the collection date.';
    case 'COLLECTION_DATE_IN_PAST':
      return 'The collection date cannot be in the past.';
    case 'MIN_RENTAL_DAYS':
      return `The minimum rental period is ${rest[0]} day(s).`;
    case 'DUPLICATE_PRODUCT_IN_CART':
      return 'The same item appears twice in your cart.';
    case 'PRODUCT_NOT_FOUND':
      return 'One of the items in your cart no longer exists.';
    case 'PRODUCT_UNAVAILABLE':
      return `"${rest[0]}" is not available for rental right now.`;
    case 'INVALID_QUANTITY':
      return `Please choose a valid quantity for "${rest[0]}".`;
    case 'INSUFFICIENT_STOCK':
      return `Only ${rest[1]} of "${rest[0]}" are available for those dates (you asked for ${rest[2]}).`;
    default:
      return 'We could not create that booking. Please check your dates and try again.';
  }
}

export class AppError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
