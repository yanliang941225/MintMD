import type {
  HostConfigField,
  ImageHostProvider,
  UploadInput,
  UploadResult,
} from "./types";
import { s3PutObject, type S3Config } from "./s3";
import { t } from "../i18n";

/* ===================== S3-compatible OSS ===================== */

export const s3Provider: ImageHostProvider = {
  id: "s3",
  name: "imgHost.s3",
  description: "imgHost.s3Desc",
  fields: [
    {
      key: "endpoint",
      label: "imgHost.endpoint",
      type: "url",
      placeholder: "https://oss-cn-hangzhou.aliyuncs.com",
      help: "imgHost.endpointHelp",
    },
    { key: "region", label: "imgHost.region", type: "text", placeholder: "oss-cn-hangzhou" },
    { key: "bucket", label: "imgHost.bucket", type: "text", placeholder: "my-bucket" },
    { key: "accessKeyId", label: "imgHost.accessKeyId", type: "text", placeholder: "LTAI…" },
    {
      key: "secretAccessKey",
      label: "imgHost.secretKey",
      type: "password",
      secret: true,
      help: "imgHost.secretKeyHelp",
    },
    {
      key: "publicUrl",
      label: "imgHost.publicUrl",
      type: "url",
      placeholder: "https://img.example.com",
      help: "imgHost.publicUrlHelp",
    },
    {
      key: "keyPrefix",
      label: "imgHost.keyPrefix",
      type: "text",
      placeholder: "mintmd",
    },
    {
      key: "pathStyle",
      label: "imgHost.pathStyle",
      type: "checkbox",
    },
  ],
  async upload(input: UploadInput, config, secrets): Promise<UploadResult> {
    const s3Config: S3Config = {
      endpoint: String(config.endpoint || ""),
      region: String(config.region || "us-east-1"),
      bucket: String(config.bucket || ""),
      accessKeyId: String(config.accessKeyId || ""),
      secretAccessKey: secrets.secretAccessKey || "",
      publicUrl: String(config.publicUrl || ""),
      pathStyle: Boolean(config.pathStyle),
      keyPrefix: String(config.keyPrefix || ""),
    };
    if (!s3Config.endpoint || !s3Config.bucket || !s3Config.accessKeyId || !s3Config.secretAccessKey) {
      throw new Error(t("imgHost.incomplete"));
    }
    const { url, key } = await s3PutObject(s3Config, input);
    return { url, ref: key };
  },
};

/* ===================== SM.MS (free) ===================== */

export const smmsProvider: ImageHostProvider = {
  id: "smms",
  name: "imgHost.smms",
  description: "imgHost.smmsDesc",
  fields: [
    {
      key: "token",
      label: "imgHost.tokenOptional",
      type: "password",
      secret: true,
      help: "imgHost.smmsTokenHelp",
    },
  ],
  async upload(input, _config, secrets): Promise<UploadResult> {
    const form = new FormData();
    form.append(
      "smfile",
      new File([input.bytes as unknown as BlobPart], input.filename, {
        type: input.mimeType,
      }),
    );
    const headers: Record<string, string> = {};
    if (secrets.token) headers.Authorization = secrets.token;

    const res = await fetch("https://sm.ms/api/v2/upload", {
      method: "POST",
      headers,
      body: form,
    });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      code?: string;
      message?: string;
      data?: { url?: string; delete?: string };
    };
    // Already uploaded → use the existing URL
    if (data.code === "image_repeated" && data.data?.url) {
      return { url: data.data.url };
    }
    if (!data.success || !data.data?.url) {
      throw new Error(
        t("imgHost.smmsFailed", { message: data.message || String(res.status) }),
      );
    }
    return { url: data.data.url, ref: data.data.delete };
  },
};

/* ===================== Lsky / Chevereto ===================== */

export const lskyProvider: ImageHostProvider = {
  id: "lsky",
  name: "imgHost.lsky",
  description: "imgHost.lskyDesc",
  fields: [
    {
      key: "apiUrl",
      label: "imgHost.apiUrl",
      type: "url",
      placeholder: "https://img.example.com/api/v1/upload",
      help: "imgHost.apiUrlHelp",
    },
    {
      key: "token",
      label: "imgHost.token",
      type: "password",
      secret: true,
    },
  ],
  async upload(input, config, secrets): Promise<UploadResult> {
    const apiUrl = String(config.apiUrl || "").trim();
    if (!apiUrl) throw new Error(t("imgHost.apiUrlRequired"));
    const form = new FormData();
    form.append(
      "file",
      new File([input.bytes as unknown as BlobPart], input.filename, {
        type: input.mimeType,
      }),
    );
    const headers: Record<string, string> = {};
    if (secrets.token) headers.Authorization = `Bearer ${secrets.token}`;

    const res = await fetch(apiUrl, { method: "POST", headers, body: form });
    const data = (await res.json().catch(() => ({}))) as {
      status?: boolean | string;
      message?: string | { message?: string };
      data?: {
        links?: { url?: string };
        url?: string;
        display_url?: string;
        delete_url?: string;
      };
    };
    const ok = data.status === true || data.status === "success";
    const url =
      data.data?.links?.url || data.data?.url || data.data?.display_url || "";
    if (!ok || !url) {
      const msg =
        typeof data.message === "string"
          ? data.message
          : data.message?.message || res.statusText;
      throw new Error(t("imgHost.lskyFailed", { message: msg || String(res.status) }));
    }
    return { url, ref: data.data?.delete_url };
  },
};

export const HOST_PROVIDERS: ImageHostProvider[] = [
  // local is handled by image-store itself, listed for UI completeness
  {
    id: "local",
    name: "imgHost.local",
    description: "imgHost.localDesc",
    fields: [],
    upload: async () => {
      throw new Error(t("imgHost.localUpload"));
    },
  },
  s3Provider,
  smmsProvider,
  lskyProvider,
];

export function getHostProvider(id: string): ImageHostProvider | undefined {
  return HOST_PROVIDERS.find((p) => p.id === id);
}

export function hostFieldsFor(id: string): HostConfigField[] {
  return getHostProvider(id)?.fields ?? [];
}
