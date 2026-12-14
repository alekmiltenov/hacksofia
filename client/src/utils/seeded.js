// Repeatable "random" numbers from a string, so decorations (tilts, barcodes, QR dots)
// look random but stay the same for the same team or person.

export function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Returns a function that gives numbers in [0, 1). */
export function seededRandom(seedText) {
  let x = hashString(String(seedText)) || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 1000) / 1000;
  };
}

export function initials(name = '') {
  return name.split(' ').map((word) => word[0] ?? '').join('').slice(0, 2).toUpperCase();
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const scrollBehavior = () => (prefersReducedMotion() ? 'auto' : 'smooth');
