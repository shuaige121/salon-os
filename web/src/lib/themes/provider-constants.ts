/**
 * Salon OS · Skin constants shared between server + client modules.
 *
 * Pulled out of `provider.tsx` so server code (`server.ts`, route handlers,
 * middleware) can import the cookie / storage key without dragging in the
 * React context, hooks, or DOM-only helpers.
 */

export const SKIN_STORAGE_KEY = 'salon_os.skin';
export const SKIN_COOKIE_NAME = 'salon_os_skin';
/** 1 year in seconds. */
export const SKIN_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
