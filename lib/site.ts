import { asset } from "./format";

// Links made on localhost would only open on that computer, so they point here instead.
const PUBLIC_SITE = "https://travel-book-gold-sigma.vercel.app";
const LOCALHOST = /^(localhost|127\.|\[::1\])/;

/** A full web address for a page of this app that works on other devices. */
export const publicURL = (path: string) => (LOCALHOST.test(location.hostname) ? PUBLIC_SITE + path : location.origin + asset(path));
