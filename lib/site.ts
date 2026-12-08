/**
 * Where the site lives and whether search engines may index it. The site is live, so it indexes by
 * default: metadata, robots.txt and the response headers all follow this one flag. Set
 * NEXT_PUBLIC_INDEXABLE=false to keep a deployment out of the index (previews, a staging domain) —
 * the Vercel preview environment is the place for that, not production.
 */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://elevensound.com";
export const INDEXABLE = process.env.NEXT_PUBLIC_INDEXABLE !== "false";
