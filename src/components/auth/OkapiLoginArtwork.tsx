"use client";

/**
 * Peeking Okapi mascot header (100% inline vector SVG — renders in 0ms with zero image delay):
 * - Left & right brown branched horns anchored at top corners
 * - Centered dark navy eyebrows & large white eyes with glossy navy pupils
 * - Round wire-rim glasses resting across the lower half of the eyes
 */
export function OkapiMascotHeader() {
  return (
    <div
      className="relative w-full select-none pointer-events-none"
      style={{ height: "clamp(195px, 27dvh, 232px)" }}
      aria-hidden="true"
    >
      {/* Left Horn (inline SVG) */}
      <svg
        viewBox="0 0 180 170"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute left-0 top-0 h-auto w-[44%] max-w-[176px]"
      >
        <path
          d="M-8 -8C10 -12 30 6 44 26C52 38 66 54 88 72C102 83 114 91 108 108C102 124 85 138 72 136C60 134 50 112 36 96C20 78 2 70 -10 58C-18 50 -16 32 -4 30C4 28 14 32 20 36C6 22 -14 6 -8 -8Z"
          fill="#873E1B"
        />
        <path
          d="M28 -10C44 -14 58 8 64 34C68 50 64 62 52 60C40 58 32 40 24 22C18 8 18 -6 28 -10Z"
          fill="#873E1B"
        />
      </svg>

      {/* Right Horn (inline SVG, mirrored) */}
      <svg
        viewBox="0 0 180 170"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute right-0 top-0 h-auto w-[44%] max-w-[176px] -scale-x-100"
      >
        <path
          d="M-8 -8C10 -12 30 6 44 26C52 38 66 54 88 72C102 83 114 91 108 108C102 124 85 138 72 136C60 134 50 112 36 96C20 78 2 70 -10 58C-18 50 -16 32 -4 30C4 28 14 32 20 36C6 22 -14 6 -8 -8Z"
          fill="#873E1B"
        />
        <path
          d="M28 -10C44 -14 58 8 64 34C68 50 64 62 52 60C40 58 32 40 24 22C18 8 18 -6 28 -10Z"
          fill="#873E1B"
        />
      </svg>

      {/* Eyebrows + Eyes + Glasses (single inline SVG — 0ms render) */}
      <div className="absolute inset-x-0 bottom-[10px] flex justify-center">
        <svg
          viewBox="0 0 260 202"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="block w-[59%] max-w-[236px] h-auto overflow-visible"
        >
          {/* Left Eyebrow */}
          <path
            d="M26 42C33 27 52 21 67 24"
            stroke="#14284B"
            strokeWidth="16"
            strokeLinecap="round"
          />
          {/* Right Eyebrow */}
          <path
            d="M193 24C208 21 227 27 234 42"
            stroke="#14284B"
            strokeWidth="16"
            strokeLinecap="round"
          />

          {/* Left Eye White */}
          <circle cx="62" cy="134" r="52" fill="#FFFFFF" />
          {/* Left Pupil */}
          <ellipse cx="70" cy="140" rx="23" ry="30" fill="#14284B" />
          {/* Left Glossy Highlight */}
          <circle cx="80" cy="126" r="7.5" fill="#FFFFFF" />

          {/* Right Eye White */}
          <circle cx="198" cy="134" r="52" fill="#FFFFFF" />
          {/* Right Pupil */}
          <ellipse cx="190" cy="140" rx="23" ry="30" fill="#14284B" />
          {/* Right Glossy Highlight */}
          <circle cx="200" cy="126" r="7.5" fill="#FFFFFF" />

          {/* Round wire-rim glasses resting across lower half of eyes */}
          <circle
            cx="93"
            cy="168"
            r="23"
            fill="rgba(255, 255, 255, 0.22)"
            stroke="#14284B"
            strokeWidth="4"
          />
          <circle
            cx="167"
            cy="168"
            r="23"
            fill="rgba(255, 255, 255, 0.22)"
            stroke="#14284B"
            strokeWidth="4"
          />
          <path
            d="M116 166C124 156 136 156 144 166"
            stroke="#14284B"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}

/**
 * Three rounded white buck teeth peeking down over the top edge of the navy card.
 */
export function OkapiPeekingTeeth() {
  return (
    <svg
      viewBox="0 0 320 42"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="pointer-events-none select-none w-full h-auto block"
      aria-hidden="true"
    >
      {/* Left tooth */}
      <path
        d="M50 0H95V13C95 25.5 85 33.5 72.5 33.5C60 33.5 50 25.5 50 13V0Z"
        fill="#FFFFFF"
      />
      {/* Middle tooth (slightly wider, close to left tooth) */}
      <path
        d="M101 0H154V12.5C154 25.5 142 33.5 127.5 33.5C113 33.5 101 25.5 101 12.5V0Z"
        fill="#FFFFFF"
      />
      {/* Right tooth (offset with a playful gap, slightly taller) */}
      <path
        d="M196 0H246V15C246 28.5 235 37 221 37C207 37 196 28.5 196 15V0Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

/**
 * Official "OKAPI" white sticker badge logo (eager high-priority load + fixed aspect ratio).
 */
export function OkapiStickerLogo({ className = "w-[248px] h-auto" }: { className?: string }) {
  return (
    <img
      src="/login/okapi-wordmark.png"
      alt="OKAPI"
      width={584}
      height={328}
      loading="eager"
      decoding="sync"
      fetchPriority="high"
      draggable={false}
      className={`select-none ${className}`}
    />
  );
}

/**
 * Crisp Google "G" vector icon in deep navy (matches mockup)
 */
export function GoogleGIcon({ className = "h-[18px] w-[18px]" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
      />
    </svg>
  );
}

/**
 * Crisp outlined white Apple vector icon (matches mockup)
 */
export function AppleIcon({ className = "h-[19px] w-[19px]" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12.2 6.4c.8-1 1.4-2.3 1.2-3.6-1.2.1-2.6.8-3.4 1.8-.7.8-1.3 2.2-1.1 3.5 1.3.1 2.5-.7 3.3-1.7Z" />
      <path d="M16.9 12.6c0-2 1.6-3 1.7-3.1-.9-1.4-2.4-1.6-2.9-1.6-1.2-.1-2.4.7-3 .7-.6 0-1.6-.7-2.6-.7-1.4 0-2.6.8-3.3 2-1.4 2.5-.4 6.2 1 8.2.7 1 1.5 2.1 2.5 2 1-.1 1.4-.6 2.6-.6 1.2 0 1.6.6 2.6.6 1.1 0 1.8-1 2.4-2 .8-1.1 1.1-2.2 1.1-2.3-.1 0-2.1-.8-2.1-3.2Z" />
    </svg>
  );
}
