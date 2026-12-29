import { useState } from "react";
import { Bot } from "lucide-react";
import { RobotMood } from "../types/game";

const MOOD_IMAGES: Record<RobotMood, string> = {
  idle: "/src/assets/images/nexora_light_idle_1798533579643.jpg",
  thinking: "/src/assets/images/nexora_light_thinking_1798533579362.jpg",
  guessing: "/src/assets/images/nexora_light_guessing_1798533581845.jpg",
  surprised: "/src/assets/images/nexora_light_surprised_1798533580898.jpg",
};

const MOOD_ALT: Record<RobotMood, string> = {
  idle: "NEXORA robot smiling warmly in a bright studio",
  thinking: "NEXORA robot tilting its head while thinking",
  guessing: "NEXORA robot looking excited while making a guess",
  surprised: "NEXORA robot looking playfully surprised",
};

interface RobotAvatarProps {
  mood: RobotMood;
  className?: string;
  floating?: boolean;
}

export function RobotAvatar({
  mood,
  className = "",
  floating = true,
}: RobotAvatarProps) {
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const src = MOOD_IMAGES[mood] || MOOD_IMAGES.idle;
  const failed = Boolean(failedSrcs[src]);

  return (
    <div
      className={`relative aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-[#F7F8FA] ${
        floating ? "animate-nexora-float" : ""
      } ${className}`}
    >
      {!failed ? (
        <img
          key={src}
          src={src}
          alt={MOOD_ALT[mood]}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrcs((prev) => ({ ...prev, [src]: true }))}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-100 p-6 text-center">
          <Bot className="h-16 w-16 text-amber-600" strokeWidth={1.5} />
          <span className="font-display text-lg font-semibold tracking-wide text-slate-800">
            NEXORA
          </span>
        </div>
      )}
    </div>
  );
}
