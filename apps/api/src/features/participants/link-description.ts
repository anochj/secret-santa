/**
 * A short description for a wishlist item given only as a link, taken from
 * the URL itself: the most readable path segment, else the site name.
 * `https://shop.example.com/products/blue-wool-scarf?ref=x` → "Blue wool scarf".
 */
export function describeLink(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "A gift from a link";
  }
  const words = parsed.pathname
    .split("/")
    .map((segment) => decodeURIComponent(segment).replace(/\.[a-z]+$/i, ""))
    .filter((segment) => /[a-z]{3,}/i.test(segment) && !/^\d+$/.test(segment))
    .map((segment) => segment.replace(/[-_+]+/g, " ").trim())
    .filter((segment) => segment.includes(" "))
    .sort((a, b) => b.length - a.length)[0];
  if (words) {
    const short = words.split(/\s+/).slice(0, 8).join(" ").toLowerCase();
    return short.charAt(0).toUpperCase() + short.slice(1);
  }
  const site = parsed.hostname.replace(/^www\./, "");
  return `Something from ${site}`;
}
