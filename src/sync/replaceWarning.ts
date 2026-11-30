import { getSync } from './state';

/**
 * A replace restore records everything that is not in the backup as deleted, and the next sync carries those deletions to every
 * other device on the account. Said in the confirmation, so nobody learns it from an empty library on their phone.
 * Its own module, loaded when the button is pressed, so the sentence is not in the app's first download.
 */
export const replaceSyncWarning = (): string =>
  getSync().user ? '\n\nYou are signed in to sync: anything on this device that is not in the copy will also be removed from your other devices at the next sync.' : '';
