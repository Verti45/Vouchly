export interface MediaBoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Computes the exact rendered rectangle of a media element inside its container
 * for `contain` or `cover` fit modes, so overlays align 1:1 with media pixels.
 */
export function computeRenderedMediaRect(
  containerWidth: number,
  containerHeight: number,
  mediaWidth: number,
  mediaHeight: number,
  fit: "contain" | "cover" = "contain"
): MediaBoxRect | null {
  if (
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    mediaWidth <= 0 ||
    mediaHeight <= 0
  ) {
    return null;
  }

  const containerAspect = containerWidth / containerHeight;
  const mediaAspect = mediaWidth / mediaHeight;

  let width: number;
  let height: number;

  if (fit === "contain") {
    if (mediaAspect > containerAspect) {
      width = containerWidth;
      height = containerWidth / mediaAspect;
    } else {
      height = containerHeight;
      width = containerHeight * mediaAspect;
    }
  } else {
    if (mediaAspect > containerAspect) {
      height = containerHeight;
      width = containerHeight * mediaAspect;
    } else {
      width = containerWidth;
      height = containerWidth / mediaAspect;
    }
  }

  return {
    left: (containerWidth - width) / 2,
    top: (containerHeight - height) / 2,
    width,
    height,
  };
}
