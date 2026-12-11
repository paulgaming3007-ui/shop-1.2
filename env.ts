import { getCloudflareContext } from "@opennextjs/cloudflare";

/** Server-only access to Worker bindings and secrets. */
export function env(): CloudflareEnv {
  return getCloudflareContext().env;
}

export function isSecureSite(): boolean {
  return env().NEXT_PUBLIC_SITE_URL.startsWith("https://");
}
