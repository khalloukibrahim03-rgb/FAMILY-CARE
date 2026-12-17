// Chunked SecureStore adapter for Supabase sessions.
// expo-secure-store limits values to 2048 bytes; Supabase session JSON can
// exceed that, so values are transparently split across keys.
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const CHUNK_SIZE = 2000;
const MARKER = "__FCOS_CHUNKS__:";

type ChunkManifest = { generation: string | null; count: number };

function parseManifest(head: string): ChunkManifest | null {
  if (!head.startsWith(MARKER)) return null;
  const value = head.slice(MARKER.length);
  // Backward compatibility with values written by the original adapter.
  if (/^\d+$/.test(value)) {
    const count = Number(value);
    return Number.isSafeInteger(count) && count > 0
      ? { generation: null, count }
      : null;
  }
  const match = /^([a-z0-9_-]+):(\d+)$/.exec(value);
  if (!match) return null;
  const count = Number(match[2]);
  return Number.isSafeInteger(count) && count > 0
    ? { generation: match[1], count }
    : null;
}

function chunkKey(key: string, manifest: ChunkManifest, index: number): string {
  return manifest.generation
    ? `${key}.${manifest.generation}.${index}`
    : `${key}.${index}`;
}

async function getStorageItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return globalThis.localStorage?.getItem(key) ?? null;
  }
  return SecureStore.getItemAsync(key);
}

async function setStorageItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    globalThis.localStorage?.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function deleteStorageItem(key: string): Promise<void> {
  if (Platform.OS === "web") {
    globalThis.localStorage?.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

async function deleteManifestChunks(key: string, manifest: ChunkManifest): Promise<void> {
  await Promise.all(
    Array.from({ length: manifest.count }, (_, index) =>
      deleteStorageItem(chunkKey(key, manifest, index)),
    ),
  );
}

async function getChunks(key: string): Promise<string | null> {
  const head = await getStorageItem(key);
  if (head == null) return null;
  const manifest = parseManifest(head);
  if (!manifest) return head.startsWith(MARKER) ? null : head;

  const parts: string[] = [];
  for (let i = 0; i < manifest.count; i += 1) {
    const part = await getStorageItem(chunkKey(key, manifest, i));
    if (part == null) return null; // corrupted store — treat as missing
    parts.push(part);
  }
  return parts.join("");
}

async function setChunks(key: string, value: string): Promise<void> {
  const previousHead = await getStorageItem(key);
  const previousManifest = previousHead ? parseManifest(previousHead) : null;

  if (value.length <= CHUNK_SIZE) {
    // Commit the new value before cleaning old chunks: an interrupted cleanup
    // must never make a valid session unreadable.
    await setStorageItem(key, value);
    if (previousManifest) await deleteManifestChunks(key, previousManifest);
    return;
  }

  // Write into a fresh generation so readers continue seeing the previous
  // complete value until every new chunk has been persisted.
  const generation = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += CHUNK_SIZE) {
    chunks.push(value.slice(i, i + CHUNK_SIZE));
  }
  const nextManifest: ChunkManifest = { generation, count: chunks.length };
  await Promise.all(
    chunks.map((chunk, i) =>
      setStorageItem(chunkKey(key, nextManifest, i), chunk),
    ),
  );
  // This single-key write is the commit point for the new session value.
  await setStorageItem(key, `${MARKER}${generation}:${chunks.length}`);
  if (previousManifest) await deleteManifestChunks(key, previousManifest);
}

async function removeChunks(key: string): Promise<void> {
  const head = await getStorageItem(key);
  const manifest = head ? parseManifest(head) : null;
  await deleteStorageItem(key);
  if (manifest) await deleteManifestChunks(key, manifest);
}

// Shape expected by supabase-js v2 auth storage.
export class LargeSecureStore {
  async getItem(key: string): Promise<string | null> {
    return getChunks(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    await setChunks(key, value);
  }

  async removeItem(key: string): Promise<void> {
    await removeChunks(key);
  }
}
