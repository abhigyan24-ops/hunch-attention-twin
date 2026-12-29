/** For the window's own text and shortcuts: macOS names its keys and settings differently. */
export const IS_MAC = typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac OS X');
/** "Ctrl K" on Windows, "⌘ K" on a Mac. */
export const modKey = (key: string | number) => `${IS_MAC ? '⌘' : 'Ctrl'} ${key}`;
