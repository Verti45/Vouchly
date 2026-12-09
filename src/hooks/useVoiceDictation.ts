"use client";

import { useState, useRef, useCallback, useEffect } from "react";

const WAVEFORM_BARS = 28;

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
  const [waveformLevels, setWaveformLevels] = useState<number[]>(() =>
    Array(WAVEFORM_BARS).fill(14)
  );

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const durationRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const meterTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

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

  const stopMeter = useCallback(() => {
    if (meterTimerRef.current) {
      clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
  }, []);

  const closeAudioContext = useCallback(() => {
    analyserRef.current = null;
    const ctx = audioCtxRef.current;
    audioCtxRef.current = null;
    if (ctx && ctx.state !== "closed") {
      ctx.close().catch(() => {});
    }
  }, []);

  const startMeter = useCallback(() => {
    stopMeter();
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.fftSize);
    meterTimerRef.current = setInterval(() => {
      const node = analyserRef.current;
      if (!node) return;
      node.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      const level = Math.min(100, Math.max(14, Math.round(14 + rms * 340)));
      setWaveformLevels((prev) => [...prev.slice(1), level]);
    }, 75);
  }, [stopMeter]);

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
    stopMeter();
    closeAudioContext();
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
  }, [clearTimer, closeAudioContext, stopMeter, stopTracks]);

  const stopAndGetBlob = useCallback(async (): Promise<{
    blob: Blob | null;
    durationSec: number;
  }> => {
    clearTimer();
    stopMeter();
    closeAudioContext();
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
  }, [audioBlob, clearTimer, closeAudioContext, stopMeter, stopTracks]);

  const reset = useCallback(() => {
    stop();
    chunksRef.current = [];
    durationRef.current = 0;
    setDurationSec(0);
    setWaveformLevels(Array(WAVEFORM_BARS).fill(14));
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
        stopMeter();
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
        startMeter();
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
      setWaveformLevels(Array(WAVEFORM_BARS).fill(14));
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          closeAudioContext();
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          startMeter();
        }
      } catch {
        // Non-fatal: recording still works without live meter
      }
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
  }, [clearTimer, closeAudioContext, finalizeBlob, startMeter, startTimer, stop, stopMeter, stopTracks]);

  useEffect(() => {
    return () => {
      clearTimer();
      stopMeter();
      closeAudioContext();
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
  }, [clearTimer, closeAudioContext, stopMeter, stopTracks]);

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
    waveformLevels,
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
