import "server-only";
import https from "node:https";
import dns from "node:dns";
import type { LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";

// Outbound HTTP for user-defined workflow steps, hardened against SSRF:
//  - https only, no redirects, 10s timeout, response size cap
//  - every address a hostname resolves to must be public unicast
//  - the socket connects to the exact address that was validated, inside the
//    lookup hook, so DNS rebinding between check and connect is impossible

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 1_000_000;

export class BlockedAddressError extends Error {}

/** True only for globally routable unicast addresses. */
export function isPublicAddress(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  // process() unwraps IPv4-mapped IPv6 (::ffff:127.0.0.1) to plain IPv4.
  return ipaddr.process(address).range() === "unicast";
}

const vettedLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { all: true, family: options.family ?? 0 }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    if (addresses.length === 0) {
      return callback(new Error(`Could not resolve ${hostname}`), "", 0);
    }
    const blocked = addresses.find((a) => !isPublicAddress(a.address));
    if (blocked) {
      return callback(new BlockedAddressError(`${hostname} resolves to a non-public address.`), "", 0);
    }
    const chosen = addresses[0];
    if (options.all) {
      (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, addresses);
    } else {
      callback(null, chosen.address, chosen.family);
    }
  });
};

export interface SafeResponse {
  status: number;
  body: string;
}

export function safeFetch(rawUrl: string, init: { method: string; body?: string }): Promise<SafeResponse> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return Promise.reject(new Error("The URL is not valid."));
  }
  if (url.protocol !== "https:") return Promise.reject(new Error("Only https:// URLs are allowed."));
  if (url.username || url.password) return Promise.reject(new Error("Credentials in URLs are not allowed."));

  // Node skips the lookup hook for IP literals, so check those directly.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (ipaddr.isValid(host) && !isPublicAddress(host)) {
    return Promise.reject(new BlockedAddressError("Private and local network addresses are blocked."));
  }

  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: init.method,
        lookup: vettedLookup,
        timeout: TIMEOUT_MS,
        headers: {
          "user-agent": "conduit-workflow/1.0",
          accept: "application/json, text/plain;q=0.9, */*;q=0.5",
          ...(init.body ? { "content-type": "application/json", "content-length": Buffer.byteLength(init.body) } : {}),
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.destroy();
          return reject(new Error(`Redirects are not followed (HTTP ${status}).`));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            res.destroy();
            return reject(new Error("Response is larger than 1 MB."));
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve({ status, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("The request timed out after 10 seconds.")));
    req.on("error", (err) =>
      reject(err instanceof BlockedAddressError ? new Error("Private and local network addresses are blocked.") : err),
    );
    if (init.body) req.write(init.body);
    req.end();
  });
}
