/**
 * useNotificationSound — Plays a sound on new chat messages and notifications.
 * Respects the user's sound_enabled setting.
 */
import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useSettings } from "@/lib/settings";

function playBeep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.15;
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // AudioContext not available (e.g. SSR or blocked)
  }
}

export function useNotificationSound() {
  const { user } = useAuth();
  const { settings } = useSettings();
  const initialised = useRef(false);

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel("sound-alerts")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (payload) => {
        // Only play sound after initial load
        if (!initialised.current) return;
        const msg = payload.new as { sender_id: string };
        if (msg.sender_id !== user.id && settings.sound_enabled) {
          playBeep();
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, (payload) => {
        if (!initialised.current) return;
        const notif = payload.new as { user_id: string };
        if (notif.user_id === user.id && settings.sound_enabled) {
          playBeep();
        }
      })
      .subscribe(() => {
        // Mark as initialised once the subscription is ready (not on historical events)
        initialised.current = true;
      });

    return () => { supabase.removeChannel(channel); };
  }, [user, settings.sound_enabled]);
}
