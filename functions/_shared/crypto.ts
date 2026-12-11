const LEGACY_PBKDF2_ITERATIONS = 100_000;
export const DEFAULT_PBKDF2_ITERATIONS = 10_000;
export const SEED_PBKDF2_ITERATIONS = 500;
const MIN_PBKDF2_ITERATIONS = 500;
const MAX_PBKDF2_ITERATIONS = 100_000;
const HASH_LENGTH_BITS = 256;
const SALT_BYTES = 16;
const TOKEN_BYTES = 32;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function clampIterations(iterations: number): number {
  if (!Number.isFinite(iterations)) return DEFAULT_PBKDF2_ITERATIONS;
  return Math.min(MAX_PBKDF2_ITERATIONS, Math.max(MIN_PBKDF2_ITERATIONS, Math.floor(iterations)));
}

function parseSaltSpec(
  saltSpec: string
): { iterations: number; rawSalt: string; storedSalt: string } {
  const versionedMatch = saltSpec.match(/^v1\$(\d+)\$([A-Za-z0-9_-]+)$/);
  if (versionedMatch) {
    const iterations = clampIterations(Number(versionedMatch[1]));
    return {
      iterations,
      rawSalt: versionedMatch[2],
      storedSalt: saltSpec,
    };
  }
  return {
    iterations: LEGACY_PBKDF2_ITERATIONS,
    rawSalt: saltSpec,
    storedSalt: saltSpec,
  };
}

export async function hashPassword(
  password: string,
  saltSpec?: string,
  iterations = DEFAULT_PBKDF2_ITERATIONS
): Promise<{ hash: string; salt: string }> {
  let effectiveIterations = clampIterations(iterations);
  let saltBytes: Uint8Array;
  let storedSalt: string;

  if (saltSpec) {
    const parsed = parseSaltSpec(saltSpec);
    effectiveIterations = parsed.iterations;
    saltBytes = fromBase64Url(parsed.rawSalt);
    storedSalt = parsed.storedSalt;
  } else {
    saltBytes = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    storedSalt = `v1$${effectiveIterations}$${toBase64Url(saltBytes)}`;
  }

  const saltArrayBuffer = new Uint8Array(saltBytes).buffer;

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltArrayBuffer,
      iterations: effectiveIterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_LENGTH_BITS
  );

  return {
    hash: toBase64Url(new Uint8Array(derivedBits)),
    salt: storedSalt,
  };
}

export async function verifyPassword(
  password: string,
  storedHash: string,
  storedSalt: string
): Promise<boolean> {
  if (!password || !storedHash || !storedSalt) return false;
  try {
    const derived = await hashPassword(password, storedSalt);
    return timingSafeEqualBytes(fromBase64Url(derived.hash), fromBase64Url(storedHash));
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));
  return toBase64Url(bytes);
}

export async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return toBase64Url(new Uint8Array(digest));
}
