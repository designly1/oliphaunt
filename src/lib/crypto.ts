import sodium from "libsodium-wrappers";

let initialized = false;

async function ensureInit() {
  if (!initialized) {
    await sodium.ready;
    initialized = true;
  }
}

function getKey(): Uint8Array {
  const secret = process.env.ENCRYPTION_KEY;
  if (!secret) throw new Error("ENCRYPTION_KEY not set");
  
  // Hash the secret to get a 32-byte key
  const encoder = new TextEncoder();
  const keyBytes = encoder.encode(secret);
  return sodium.crypto_generichash(32, keyBytes);
}

export async function encrypt(plaintext: string): Promise<string> {
  await ensureInit();
  
  const key = getKey();
  const nonce = sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES);
  const encoder = new TextEncoder();
  const messageBytes = encoder.encode(plaintext);
  
  const ciphertext = sodium.crypto_secretbox_easy(messageBytes, nonce, key);
  
  // Combine nonce + ciphertext and encode as base64
  const combined = new Uint8Array(nonce.length + ciphertext.length);
  combined.set(nonce);
  combined.set(ciphertext, nonce.length);
  
  return sodium.to_base64(combined, sodium.base64_variants.ORIGINAL);
}

export async function decrypt(encrypted: string): Promise<string> {
  await ensureInit();
  
  const key = getKey();
  const combined = sodium.from_base64(encrypted, sodium.base64_variants.ORIGINAL);
  
  const nonce = combined.slice(0, sodium.crypto_secretbox_NONCEBYTES);
  const ciphertext = combined.slice(sodium.crypto_secretbox_NONCEBYTES);
  
  const decrypted = sodium.crypto_secretbox_open_easy(ciphertext, nonce, key);
  const decoder = new TextDecoder();
  
  return decoder.decode(decrypted);
}

