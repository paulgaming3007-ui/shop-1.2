// Usage: node scripts/hash-password.mjs "my password" you@example.com "Your Name"
// Prints the SQL to create the first host account (run it in the Supabase SQL editor).
const [password, email, name] = process.argv.slice(2);
if (!password || !email || !name) { console.error('Usage: node scripts/hash-password.mjs "<password>" <email> "<display name>"'); process.exit(1); }
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256);
const esc = (s) => s.replace(/'/g, "''");
console.log(`insert into host_accounts (email, password_hash, display_name) values ('${esc(email)}', '100000$${hex(salt)}$${hex(bits)}', '${esc(name)}');`);
