"use client";

import { useState, useRef, useCallback, useEffect } from "react";

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function useVoiceDictation(onTranscriptChange?: (text: string) => void) {
  const [isListening, setIsListening] = useState(false); // actively recording
  const [isPaused, setIsPaused] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const durationRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    clearTimer();
    timerRef.current = setInterval(() => {
      durationRef.current += 1;
      setDurationSec(durationRef.current);
    }, 1000);
  }, [clearTimer]);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const finalizeBlob = useCallback(() => {
    if (chunksRef.current.length === 0) return;
    const mimeType = mediaRecorderRef.current?.mimeType || "audio/webm";
    const blob = new Blob(chunksRef.current, { type: mimeType });
    setAudioBlob(blob);
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(blob);
    });
    const label = `Voice note (${formatDuration(durationRef.current)})`;
    onTranscriptChange?.(label);
  }, [onTranscriptChange]);

  const stop = useCallback(() => {
    clearTimer();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    stopTracks();
    setIsListening(false);
    setIsPaused(false);
  }, [clearTimer, stopTracks]);

  const stopAndGetBlob = useCallback(async (): Promise<{
    blob: Blob | null;
    durationSec: number;
  }> => {
    clearTimer();
    const rec = mediaRecorderRef.current;
    const dur = durationRef.current;
    if (rec && rec.state !== "inactive") {
      await new Promise<void>((resolve) => {
        const prevOnStop = rec.onstop;
        rec.onstop = (ev) => {
          if (typeof prevOnStop === "function") {
            prevOnStop.call(rec, ev);
          }
          resolve();
        };
        try {
          rec.stop();
        } catch {
          resolve();
        }
      });
      mediaRecorderRef.current = null;
      stopTracks();
      setIsListening(false);
      setIsPaused(false);
    }
    if (chunksRef.current.length === 0) {
      return { blob: audioBlob, durationSec: dur };
    }
    const mimeType = chunksRef.current[0]?.type || "audio/webm";
    return {
      blob: new Blob(chunksRef.current, { type: mimeType }),
      durationSec: dur,
    };
  }, [audioBlob, clearTimer, stopTracks]);

  const reset = useCallback(() => {
    stop();
    chunksRef.current = [];
    durationRef.current = 0;
    setDurationSec(0);
    setAudioBlob(null);
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setError(null);
  }, [stop]);

  const toggle = useCallback(async () => {
    const rec = mediaRecorderRef.current;

    // 1. Currently recording -> Pause
    if (rec && rec.state === "recording") {
      try {
        rec.pause();
        clearTimer();
        setIsListening(false);
        setIsPaused(true);
        // Request data so paused preview is immediately playable
        rec.requestData();
      } catch {
        stop();
      }
      return;
    }

    // 2. Currently paused -> Resume
    if (rec && rec.state === "paused") {
      try {
        rec.resume();
        startTimer();
        setIsListening(true);
        setIsPaused(false);
      } catch {
        stop();
      }
      return;
    }

    // 3. Start a fresh voice recording
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Voice recording is not supported in this browser.");
      return;
    }

    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      durationRef.current = 0;
      setDurationSec(0);
      setAudioBlob(null);
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });

      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
          if (recorder.state === "paused") {
            finalizeBlob();
          }
        }
      };

      recorder.onstop = () => {
        finalizeBlob();
        stopTracks();
      };

      mediaRecorderRef.current = recorder;
      recorder.start(500);
      startTimer();
      setIsListening(true);
      setIsPaused(false);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError("Microphone permission denied. Allow mic access in browser settings.");
      } else if (name === "NotFoundError") {
        setError("No microphone found on this device.");
      } else {
        setError("Unable to start voice recording.");
      }
      setIsListening(false);
      setIsPaused(false);
    }
  }, [clearTimer, finalizeBlob, startTimer, stop, stopTracks]);

  useEffect(() => {
    return () => {
      clearTimer();
      const rec = mediaRecorderRef.current;
      if (rec && rec.state !== "inactive") {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      stopTracks();
    };
  }, [clearTimer, stopTracks]);

  const formattedDuration = formatDuration(durationSec);
  const fullText =
    isListening || isPaused || audioUrl
      ? `Voice note (${formattedDuration})`
      : "";

  return {
    isListening,
    isPaused,
    durationSec,
    formattedDuration,
    audioUrl,
    audioBlob,
    transcript: fullText,
    interim: "",
    fullText,
    error,
    toggle,
    stop,
    stopAndGetBlob,
    reset,
  };
}
