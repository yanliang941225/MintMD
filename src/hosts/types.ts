/** Image storage backends — local folder or a remote image host / OSS. */

import type { MessageKey } from "../i18n";

export type HostKind = "local" | "s3" | "smms" | "lsky";

export interface UploadResult {
  /** Public URL to embed in Markdown. */
  url: string;
  /** Optional delete token / object key for later cleanup. */
  ref?: string;
}

export interface UploadInput {
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
}

/** Per-provider config shape (values only — secrets go to the keychain). */
export interface HostConfigField {
  key: string;
  label: MessageKey;
  type: "text" | "password" | "number" | "url" | "checkbox";
  placeholder?: string;
  help?: MessageKey;
  /** Stored in the OS keychain instead of the JSON config. */
  secret?: boolean;
}

export interface ImageHostProvider {
  id: HostKind;
  name: MessageKey;
  /** Short description shown in settings. */
  description: MessageKey;
  fields: HostConfigField[];
  /**
   * Upload and return a public URL.
   * `config` holds non-secret values; `secrets` holds keychain-backed ones.
   */
  upload(
    input: UploadInput,
    config: Record<string, string | number | boolean>,
    secrets: Record<string, string>,
  ): Promise<UploadResult>;
}

export interface ImageHostSettings {
  /** Which backend images go to. */
  active: HostKind;
  /** Non-secret config per provider id. */
  configs: Partial<Record<HostKind, Record<string, string | number | boolean>>>;
}
