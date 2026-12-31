/**
 * The DEV button with its tools for testing. On in `npm run dev`, and in a build that asks for it with
 * NEXT_PUBLIC_LIFEOS_CHEATS=1, such as the Android test app. Never on by itself in a build for players.
 */
export const cheats = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_LIFEOS_CHEATS === "1";
