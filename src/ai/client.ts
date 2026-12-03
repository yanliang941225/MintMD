import type { ChatImage, ModelProfile } from "../types";
import { chatWithProfile, type WireMessage } from "./providers";

/** Non-agent single-turn completion (selection tools, quick actions). */
export async function completeOnce(
  profile: ModelProfile,
  system: string,
  user: string,
  onDelta: (d: string) => void,
): Promise<string> {
  const msgs: WireMessage[] = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
  let out = "";
  await chatWithProfile(profile, msgs, [], {
    onTextDelta: (d) => {
      out += d;
      onDelta(d);
    },
    onDone: (r) => {
      if (r.content) out = r.content;
    },
    onError: (e) => {
      throw new Error(e);
    },
  });
  return out;
}

export function imagesToWire(images: ChatImage[]): ChatImage[] {
  return images;
}
