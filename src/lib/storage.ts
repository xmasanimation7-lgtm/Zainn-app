/**
 * Storage Utility
 *
 * Provides signed URL generation for private storage buckets.
 * Buckets "attachments" and "task-attachments" are private and require signed URLs.
 * The "avatars" bucket remains public.
 */
import { supabase } from "@/integrations/supabase/client";
import { useState, useEffect } from "react";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

/** Default signed URL expiration: 1 hour */
const DEFAULT_EXPIRES_IN = 3600;

/** Buckets that are private and need signed URLs */
const PRIVATE_BUCKETS = ["attachments", "task-attachments"];

/**
 * Parse a Supabase public-format storage URL into bucket + path.
 * Works with URLs like: https://{ref}.supabase.co/storage/v1/object/public/{bucket}/{path}
 */
export function parseStorageUrl(url: string): { bucket: string; path: string } | null {
  if (!url || !url.startsWith("http")) return null;
  const match = url.match(/\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/);
  if (match) return { bucket: match[1], path: decodeURIComponent(match[2]) };
  return null;
}

/**
 * Upload a file to a storage bucket and return the storage path (not URL).
 * For private buckets this path is used later with createSignedUrl.
 */
export async function uploadFile(bucket: string, path: string, file: File | Blob, options?: { upsert?: boolean }) {
  const { error } = await supabase.storage.from(bucket).upload(path, file, options);
  if (error) throw error;
  return path;
}

/**
 * Get a usable URL for a storage object.
 * - For private buckets: creates a signed URL.
 * - For public buckets (avatars): returns the public URL.
 * - For non-storage URLs: returns them as-is.
 * - Accepts either a full public URL (legacy) or a raw path + bucket.
 */
export async function getStorageUrl(
  urlOrPath: string,
  bucket?: string,
  expiresIn = DEFAULT_EXPIRES_IN
): Promise<string | null> {
  if (!urlOrPath) return null;

  let resolvedBucket: string;
  let resolvedPath: string;

  if (urlOrPath.startsWith("http")) {
    const parsed = parseStorageUrl(urlOrPath);
    if (!parsed) return urlOrPath; // Not a storage URL — return as-is
    resolvedBucket = parsed.bucket;
    resolvedPath = parsed.path;
  } else {
    if (!bucket) return null;
    resolvedBucket = bucket;
    resolvedPath = urlOrPath;
  }

  // Public buckets don't need signed URLs
  if (!PRIVATE_BUCKETS.includes(resolvedBucket)) {
    const { data } = supabase.storage.from(resolvedBucket).getPublicUrl(resolvedPath);
    return data.publicUrl;
  }

  const { data, error } = await supabase.storage
    .from(resolvedBucket)
    .createSignedUrl(resolvedPath, expiresIn);

  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/** Simple in-memory cache for signed URLs to avoid repeated API calls */
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

async function getCachedSignedUrl(urlOrPath: string, bucket?: string): Promise<string | null> {
  const cacheKey = `${bucket || ""}:${urlOrPath}`;
  const cached = signedUrlCache.get(cacheKey);

  // Use cached value if it hasn't expired (with 5-min buffer)
  if (cached && cached.expiresAt > Date.now() + 5 * 60 * 1000) {
    return cached.url;
  }

  const signedUrl = await getStorageUrl(urlOrPath, bucket);
  if (signedUrl) {
    signedUrlCache.set(cacheKey, {
      url: signedUrl,
      expiresAt: Date.now() + DEFAULT_EXPIRES_IN * 1000,
    });
  }
  return signedUrl;
}

/**
 * React hook: resolves a storage URL (public or private) into a displayable URL.
 * Handles caching and expiration automatically.
 */
export function useSignedUrl(urlOrPath: string | null | undefined, bucket?: string): string | null {
  const [resolved, setResolved] = useState<string | null>(null);

  useEffect(() => {
    if (!urlOrPath) {
      setResolved(null);
      return;
    }

    // Not a storage URL — use directly
    const parsed = parseStorageUrl(urlOrPath);
    if (!urlOrPath.startsWith("http") && !bucket) {
      setResolved(null);
      return;
    }
    if (urlOrPath.startsWith("http") && !parsed) {
      setResolved(urlOrPath);
      return;
    }

    // Check if it's a private bucket
    const targetBucket = parsed?.bucket || bucket;
    if (targetBucket && !PRIVATE_BUCKETS.includes(targetBucket)) {
      setResolved(urlOrPath); // Public bucket, use URL directly
      return;
    }

    let cancelled = false;
    getCachedSignedUrl(urlOrPath, bucket).then((url) => {
      if (!cancelled) setResolved(url);
    });
    return () => { cancelled = true; };
  }, [urlOrPath, bucket]);

  return resolved;
}

/**
 * Resolve multiple URLs (e.g. task attachment_urls array) to signed URLs.
 */
export function useSignedUrls(urls: string[] | null | undefined, bucket?: string): (string | null)[] {
  const [resolved, setResolved] = useState<(string | null)[]>([]);

  useEffect(() => {
    if (!urls || urls.length === 0) {
      setResolved([]);
      return;
    }

    let cancelled = false;
    Promise.all(urls.map((u) => getCachedSignedUrl(u, bucket))).then((results) => {
      if (!cancelled) setResolved(results);
    });
    return () => { cancelled = true; };
  }, [urls?.join(","), bucket]);

  return resolved;
}
