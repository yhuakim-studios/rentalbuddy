/**
 * Shared form-state shapes and their initial values.
 * These live outside the "use server" modules because a server-action file may
 * only export async functions.
 */

export interface FormState {
  error: string | null;
  success: string | null;
}
export const INITIAL_FORM_STATE: FormState = { error: null, success: null };

export interface CheckoutState {
  error: string | null;
  fieldErrors: Record<string, string>;
}
export const INITIAL_CHECKOUT_STATE: CheckoutState = { error: null, fieldErrors: {} };

export interface TrackState {
  error: string | null;
}
export const INITIAL_TRACK_STATE: TrackState = { error: null };

export interface AuthState {
  error: string | null;
  notice: string | null;
}
export const INITIAL_AUTH_STATE: AuthState = { error: null, notice: null };
