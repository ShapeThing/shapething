// Copied from the image lightbox of @shapething/shacl-renderer
// (src/widgets/implementations/shui/viewers/ImageViewer/lightbox.ts).

/** One value of object-position (a percentage or a length) as an offset in pixels. */
const objectOffset = (value: string | undefined, free: number) => {
  if (!value) return free / 2;
  if (value.endsWith("%")) return (free * parseFloat(value)) / 100;
  return parseFloat(value) || 0;
};

/**
 * Where the image is on the screen, for the zoom animation of PhotoSwipe. PhotoSwipe only knows the
 * box of the element, so the image is placed inside it the way object-fit and object-position do; a
 * cropped image gets the visible part as its innerRect.
 */
export const renderedImageBounds = (img: HTMLImageElement, width: number, height: number) => {
  const rect = img.getBoundingClientRect();
  const style = getComputedStyle(img);
  const fit = style.objectFit;
  if (!width || !height || fit === "fill" || fit === "") {
    return { x: rect.left, y: rect.top, w: rect.width };
  }

  // cover fills the box, contain (and scale-down) fits inside it.
  const scales = [rect.width / width, rect.height / height];
  const scale = fit === "cover" ? Math.max(...scales) : Math.min(...scales);

  const [positionX, positionY] = style.objectPosition.split(" ");
  const offsetX = objectOffset(positionX, rect.width - width * scale);
  const offsetY = objectOffset(positionY, rect.height - height * scale);
  const bounds = { x: rect.left + offsetX, y: rect.top + offsetY, w: width * scale };

  // Contained: the whole image is visible, so it zooms from exactly there.
  if (offsetX >= 0 && offsetY >= 0) return bounds;
  return { ...bounds, innerRect: { x: offsetX, y: offsetY, w: rect.width, h: rect.height } };
};
