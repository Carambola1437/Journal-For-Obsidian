/**
 * Local encryption for map API keys stored in data.json.
 *
 * Uses AES-GCM with a key derived via PBKDF2 from a per-vault random salt and
 * an application-specific pepper. Keys are decrypted into memory at plugin
 * load and never written as plaintext to data.json.
 *
 * Note: since decryption material ships with the plugin, this protects against
 * casual inspection / accidental sharing of data.json, not against an attacker
 * with full access to both the vault and the plugin source.
 */

const PREFIX = 'enc:v1:';
const PEPPER = 'apple-journal-for-obsidian/secret-storage/v1';
const PBKDF2_ITERATIONS = 100_000;

function bytesToBase64(bytes: Uint8Array): string {
	let binary = '';
	for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
	return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

export function generateSalt(): string {
	return bytesToBase64(crypto.getRandomValues(new Uint8Array(16)));
}

async function deriveKey(saltBase64: string): Promise<CryptoKey> {
	const keyMaterial = await crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(PEPPER),
		'PBKDF2',
		false,
		['deriveKey']
	);
	return crypto.subtle.deriveKey(
		{
			name: 'PBKDF2',
			salt: base64ToBytes(saltBase64),
			iterations: PBKDF2_ITERATIONS,
			hash: 'SHA-256',
		},
		keyMaterial,
		{ name: 'AES-GCM', length: 256 },
		false,
		['encrypt', 'decrypt']
	);
}

export async function encryptSecret(plain: string, salt: string): Promise<string> {
	if (!plain) return '';
	try {
		const key = await deriveKey(salt);
		const iv = crypto.getRandomValues(new Uint8Array(12));
		const ciphertext = await crypto.subtle.encrypt(
			{ name: 'AES-GCM', iv },
			key,
			new TextEncoder().encode(plain)
		);
		const combined = new Uint8Array(iv.length + ciphertext.byteLength);
		combined.set(iv, 0);
		combined.set(new Uint8Array(ciphertext), iv.length);
		return PREFIX + bytesToBase64(combined);
	} catch {
		return '';
	}
}

export async function decryptSecret(stored: string, salt: string): Promise<string> {
	if (!stored) return '';
	// Legacy plaintext value (migrated on first save)
	if (!stored.startsWith(PREFIX)) return stored;
	try {
		const key = await deriveKey(salt);
		const combined = base64ToBytes(stored.slice(PREFIX.length));
		const iv = combined.slice(0, 12);
		const ciphertext = combined.slice(12);
		const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
		return new TextDecoder().decode(plain);
	} catch {
		return '';
	}
}
