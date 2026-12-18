// The styles the graph takes from its stylesheets, written onto each element of the copy, so the
// file looks the same outside the page.
const properties = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "stroke-opacity",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "letter-spacing",
  "text-transform",
  "text-anchor",
  "dominant-baseline",
  "text-decoration",
];

// The whole graph, not the part in view, as a standalone SVG file on the given background.
export function graphSvg(
  svg: SVGSVGElement,
  size: { left?: number; top?: number; width: number; height: number },
  background: string,
): string {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const originals = [svg, ...svg.querySelectorAll("*")];
  const copies = [copy, ...copy.querySelectorAll("*")];
  originals.forEach((original, index) => {
    const element = copies[index] as SVGElement;
    const computed = getComputedStyle(original);
    element.setAttribute(
      "style",
      properties.map((name) => `${name}:${computed.getPropertyValue(name)}`).join(";"),
    );
    element.removeAttribute("class");
  });
  // The boxes' toolbars (shown on hover) are no part of the picture.
  originals.forEach((original, index) => {
    if (original.matches(".st-graph__toolbar, .st-graph__toolbar-bridge")) copies[index]!.remove();
  });

  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("viewBox", `${size.left ?? 0} ${size.top ?? 0} ${size.width} ${size.height}`);
  copy.setAttribute("width", String(size.width));
  copy.setAttribute("height", String(size.height));
  // The pan and zoom aren't part of it.
  const viewport = copy.querySelector(":scope > g");
  if (viewport instanceof SVGElement) viewport.style.removeProperty("transform");
  const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  rect.setAttribute("x", String(size.left ?? 0));
  rect.setAttribute("y", String(size.top ?? 0));
  rect.setAttribute("width", String(size.width));
  rect.setAttribute("height", String(size.height));
  rect.setAttribute("fill", background);
  copy.insertBefore(rect, copy.firstChild);
  return new XMLSerializer().serializeToString(copy);
}

export function download(content: string, type: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
