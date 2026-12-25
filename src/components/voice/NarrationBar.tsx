"use client";

import React, { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, X, Loader2 } from "lucide-react";

interface NarrationBarProps {
  visible: boolean;
  captionText: string;
  spokenText: string;
  showcaseKey?: string;
  autoTriggerKey?: string;
  onClose: () => void;
}

export function NarrationBar({
  visible,
  captionText,
  spokenText,
  showcaseKey,
  autoTriggerKey,
  onClose,
}: NarrationBarProps) {
  const [status, setStatus] = useState<"idle" | "loading" | "playing" | "caption">("idle");
  const [providerLabel, setProviderLabel] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastSpokenRef = useRef<string>("");

  const playSpeech = async (textToSpeak: string) => {
    if (muted || !textToSpeak.trim()) {
      setStatus("caption");
      return;
    }

    // Stop any previous playback
    audioRef.current?.pause();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    setStatus("loading");
    try {
      const res = await fetch("/api/narrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: textToSpeak,
          showcaseKey,
        }),
      });

      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        setProviderLabel("Powered by ElevenLabs");
        setStatus("playing");
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setStatus("caption");
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          fallbackWebSpeech(textToSpeak);
        };
        await audio.play();
        return;
      }
    } catch {
      // Fall through silently to browser speech
    }

    fallbackWebSpeech(textToSpeak);
  };

  const fallbackWebSpeech = (textToSpeak: string) => {
    setProviderLabel("Browser voice");
    if (typeof window !== "undefined" && "speechSynthesis" in window && !muted) {
      const utter = new SpeechSynthesisUtterance(textToSpeak);
      utter.rate = 1.02;
      utter.onend = () => setStatus("caption");
      utter.onerror = () => setStatus("caption");
      setStatus("playing");
      window.speechSynthesis.speak(utter);
    } else {
      setStatus("caption");
    }
  };

  useEffect(() => {
    if (!visible) {
      audioRef.current?.pause();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }
    const key = `${autoTriggerKey ?? ""}:${spokenText}`;
    if (key === lastSpokenRef.current) return;
    lastSpokenRef.current = key;
    const timer = window.setTimeout(() => {
      void playSpeech(spokenText);
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, spokenText, autoTriggerKey, muted]);

  if (!visible) return null;

  return (
    <div className="border-t border-[#E4E4E7] bg-[#FAF9F6] px-4 py-3">
      <div className="flex items-start gap-3">
        <button
          type="button"
          aria-label={muted ? "Unmute narration" : "Mute narration"}
          onClick={() => setMuted((m) => !m)}
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#0F766E] transition hover:border-[#0F766E]"
        >
          {status === "loading" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : muted ? (
            <VolumeX className="h-3.5 w-3.5 text-[#52525B]" />
          ) : (
            <Volume2 className="h-3.5 w-3.5" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-xs leading-relaxed text-[#18181B]">{captionText}</p>
          {providerLabel && (
            <p className="mt-0.5 text-[10px] font-medium tracking-wide text-[#52525B]">
              {providerLabel}
            </p>
          )}
        </div>

        <button
          type="button"
          aria-label="Close narration bar"
          onClick={onClose}
          className="rounded-md p-1 text-[#52525B] hover:bg-white hover:text-[#18181B]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
