// Usage: ACCESS_CODE_PEPPER=<same value as the Worker secret> node scripts/generate-access-code.mjs "label"
// Prints the plaintext code ONCE plus the SQL that stores only its hash.
const pepper = process.env.ACCESS_CODE_PEPPER;
if (!pepper) { console.error("Set ACCESS_CODE_PEPPER first."); process.exit(1); }
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const chars = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => ALPHABET[b % 32]);
const code = [0, 4, 8, 12].map((i) => chars.slice(i, i + 4).join("")).join("-");
const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(code.replace(/-/g, "")));
const hash = [...new Uint8Array(sig)].map((x) => x.toString(16).padStart(2, "0")).join("");
console.log(`Access code (give to customer, not stored): ${code}`);
console.log(`insert into access_codes (code_hash, label) values ('${hash}', '${(process.argv[2] ?? "").replace(/'/g, "''")}');`);
