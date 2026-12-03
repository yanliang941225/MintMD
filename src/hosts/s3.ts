/**
 * Minimal AWS SigV4 signer for S3-compatible object PUT.
 * Works with Aliyun OSS, Tencent COS, Qiniu Kodo, Cloudflare R2, MinIO…
 */
import { t } from "../i18n";

export interface S3Config {
  endpoint: string; // e.g. https://oss-cn-hangzhou.aliyuncs.com
  region: string; // e.g. oss-cn-hangzhou / ap-guangzhou / auto
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Public URL prefix; defaults to virtual-host / path-style endpoint. */
  publicUrl: string;
  /** Use path-style (MinIO / some gateways) instead of virtual-host style. */
  pathStyle: boolean;
  /** Key prefix inside the bucket, e.g. mintmd */
  keyPrefix: string;
}

const encoder = new TextEncoder();

async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(data));
}

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function sha256Hex(data: Uint8Array | string): Promise<string> {
  const bytes = typeof data === "string" ? encoder.encode(data) : data;
  return crypto.subtle.digest("SHA-256", bytes as BufferSource).then(toHex);
}

function uriEncode(str: string, encodeSlash: boolean): string {
  return [...str]
    .map((ch) => {
      if (/[A-Za-z0-9\-._~]/.test(ch)) return ch;
      if (ch === "/" && !encodeSlash) return ch;
      return [...encoder.encode(ch)]
        .map((b) => `%${b.toString(16).toUpperCase().padStart(2, "0")}`)
        .join("");
    })
    .join("");
}

/** Build the object key: [prefix/]yyyy/mm/dd/<timestamp>-<filename> */
export function buildObjectKey(filename: string, prefix = ""): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const safe = filename.replace(/[^\w.\-]+/g, "_").slice(-80) || "image.png";
  const cleanPrefix = prefix.replace(/^\//, "").replace(/\/*$/, "");
  return `${cleanPrefix ? `${cleanPrefix}/` : ""}${y}/${m}/${d}/${Date.now()}-${safe}`;
}

function normalizeEndpoint(endpoint: string): URL {
  const raw = endpoint.trim().replace(/\/$/, "");
  return new URL(raw.includes("://") ? raw : `https://${raw}`);
}

/** Public URL for an uploaded object. */
export function publicUrlFor(config: S3Config, key: string): string {
  const base = (config.publicUrl || "").trim().replace(/\/$/, "");
  if (base) return `${base}/${key.replace(/^\//, "")}`;
  const endpoint = normalizeEndpoint(config.endpoint);
  if (config.pathStyle) {
    return `${endpoint.origin}/${config.bucket}/${key}`;
  }
  return `${endpoint.protocol}//${config.bucket}.${endpoint.host}/${key}`;
}

/** PUT an object with SigV4 auth. Returns the public URL. */
export async function s3PutObject(
  config: S3Config,
  input: { bytes: Uint8Array; filename: string; mimeType: string },
): Promise<{ url: string; key: string }> {
  const key = buildObjectKey(input.filename, config.keyPrefix);
  const endpoint = normalizeEndpoint(config.endpoint);
  const host = config.pathStyle
    ? endpoint.host
    : `${config.bucket}.${endpoint.host}`;
  const path = config.pathStyle ? `/${config.bucket}/${key}` : `/${key}`;
  const requestUrl = `${endpoint.protocol}//${host}${path.split("/").map((s) => uriEncode(s, true)).join("/")}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = await sha256Hex(input.bytes);
  const region = config.region || "us-east-1";
  const service = "s3";

  const canonicalUri = path
    .split("/")
    .map((seg) => uriEncode(seg, true))
    .join("/");
  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [
    "PUT",
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = await hmac(encoder.encode(`AWS4${config.secretAccessKey}`), dateStamp);
  const kRegion = await hmac(kDate, region);
  const kService = await hmac(kRegion, service);
  const kSigning = await hmac(kService, "aws4_request");
  const signature = toHex(await hmac(kSigning, stringToSign));

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(requestUrl, {
    method: "PUT",
    headers: {
      Authorization: authorization,
      "Content-Type": input.mimeType || "application/octet-stream",
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
    },
    body: input.bytes as unknown as BodyInit,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      t("imgHost.uploadFailed", { status: res.status, body: text.slice(0, 200) }),
    );
  }

  return { url: publicUrlFor(config, key), key };
}
