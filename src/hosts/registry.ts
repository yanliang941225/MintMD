import type {
  HostConfigField,
  ImageHostProvider,
  UploadInput,
  UploadResult,
} from "./types";
import { s3PutObject, type S3Config } from "./s3";

/* ===================== S3-compatible OSS ===================== */

export const s3Provider: ImageHostProvider = {
  id: "s3",
  name: "S3 兼容 OSS",
  description: "阿里云 OSS / 腾讯云 COS / 七牛 / R2 / MinIO —— 填 endpoint + 密钥即可",
  fields: [
    {
      key: "endpoint",
      label: "Endpoint",
      type: "url",
      placeholder: "https://oss-cn-hangzhou.aliyuncs.com",
      help: "不含桶名的接口地址",
    },
    { key: "region", label: "Region", type: "text", placeholder: "oss-cn-hangzhou" },
    { key: "bucket", label: "Bucket", type: "text", placeholder: "my-bucket" },
    { key: "accessKeyId", label: "AccessKey ID", type: "text", placeholder: "LTAI…" },
    {
      key: "secretAccessKey",
      label: "AccessKey Secret",
      type: "password",
      secret: true,
      help: "存入系统钥匙串，不写入配置文件",
    },
    {
      key: "publicUrl",
      label: "公开访问前缀（可选）",
      type: "url",
      placeholder: "https://img.example.com",
      help: "绑定的自定义域名/CDN；留空则用默认地址",
    },
    {
      key: "keyPrefix",
      label: "对象路径前缀",
      type: "text",
      placeholder: "mintmd",
    },
    {
      key: "pathStyle",
      label: "使用 Path-Style（MinIO 等选此项）",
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
      throw new Error("S3 配置不完整：endpoint / bucket / AccessKey 必填");
    }
    const { url, key } = await s3PutObject(s3Config, input);
    return { url, ref: key };
  },
};

/* ===================== SM.MS (free) ===================== */

export const smmsProvider: ImageHostProvider = {
  id: "smms",
  name: "SM.MS 免费图床",
  description: "免费额度，无需配置即可匿名上传；也可填 API Token",
  fields: [
    {
      key: "token",
      label: "API Token（可选）",
      type: "password",
      secret: true,
      help: "https://sm.ms/home/apitoken 获取",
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
      throw new Error(`SM.MS 上传失败：${data.message || res.status}`);
    }
    return { url: data.data.url, ref: data.data.delete };
  },
};

/* ===================== Lsky / Chevereto ===================== */

export const lskyProvider: ImageHostProvider = {
  id: "lsky",
  name: "Lsky / Chevereto 图床",
  description: "自建兰空图床或任意 Chevereto 兼容站点",
  fields: [
    {
      key: "apiUrl",
      label: "API 地址",
      type: "url",
      placeholder: "https://img.example.com/api/v1/upload",
      help: "兰空默认 /api/v1/upload；Chevereto 为 /api/1/upload",
    },
    {
      key: "token",
      label: "Bearer Token",
      type: "password",
      secret: true,
    },
  ],
  async upload(input, config, secrets): Promise<UploadResult> {
    const apiUrl = String(config.apiUrl || "").trim();
    if (!apiUrl) throw new Error("请填写图床 API 地址");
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
      throw new Error(`图床上传失败：${msg || res.status}`);
    }
    return { url, ref: data.data?.delete_url };
  },
};

export const HOST_PROVIDERS: ImageHostProvider[] = [
  // local is handled by image-store itself, listed for UI completeness
  {
    id: "local",
    name: "本地目录",
    description: "保存到文档旁的 *.assets/ 文件夹（离线可用，推荐）",
    fields: [],
    upload: async () => {
      throw new Error("本地存储由编辑器直接处理");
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
