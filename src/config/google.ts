/**
 * Google backup settings. See docs/GOOGLE_BACKUP.md for how to get the client ID.
 * A client ID is public by design, so it is fine to commit. Never put a client secret here.
 * While this is empty, Google backup is off and the app contacts no other server.
 */
export const GOOGLE_CLIENT_ID = ''

/** Access to this app's own hidden folder only. The app cannot see any other file in Drive. */
export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
export const GOOGLE_SIGN_IN = 'https://accounts.google.com/gsi/'
export const GOOGLE_API = 'https://www.googleapis.com'

export const isGoogleConfigured = GOOGLE_CLIENT_ID !== ''
