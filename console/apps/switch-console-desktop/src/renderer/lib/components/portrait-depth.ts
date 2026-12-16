const ns = 'http://www.w3.org/2000/svg';
const shapes = new Set([
  'svg',
  'g',
  'defs',
  'use',
  'path',
  'rect',
  'circle',
  'ellipse',
  'polygon',
  'line',
  'polyline',
  'clipPath',
]);
const geometry = new Set([
  'viewBox',
  'shape-rendering',
  'd',
  'transform',
  'x',
  'y',
  'x1',
  'x2',
  'y1',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'width',
  'height',
  'points',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'fill-rule',
  'clip-rule',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
]);

// Rebuild only drawing primitives. IDs and references stay local to this portrait,
// including when the same seed appears on two different agents.
export function drawing(
  source: Element,
  prefix: string,
  budget: { remaining: number },
  depth = 0
): SVGElement | null {
  if (depth > 24 || --budget.remaining < 0)
    throw new Error('Avatar drawing exceeds its geometry budget');
  if (!shapes.has(source.localName)) return null;
  const instance = source.localName === 'use';
  const node = document.createElementNS(ns, instance ? 'g' : source.localName);
  for (const { name, value } of Array.from(source.attributes)) {
    if (geometry.has(name)) node.setAttribute(name, value);
    else if ((name === 'fill' || name === 'stroke') && /^(none|#[0-9a-f]{3,8})$/i.test(value))
      node.setAttribute(name, value);
    else if (name === 'id' && source.localName === 'clipPath') node.id = prefix + value;
    else if (name === 'clip-path' && /^url\(#[\w-]+\)$/.test(value))
      node.setAttribute(name, value.replace('#', '#' + prefix));
    else if (name === 'class' && ['dbga-hop', 'dbga-eye', 'dbga-look'].includes(value))
      node.setAttribute(name, value);
  }
  // A <use> instance paints a shadow tree. Expand the same local geometry
  // so Chromium applies gaze and eyelid transforms to the eyes it paints.
  if (instance) {
    const href = source.getAttribute('href');
    const target = href?.startsWith('#') && source.ownerDocument.getElementById(href.slice(1));
    if (target) {
      const shape = drawing(target, prefix, budget, depth + 1);
      if (shape) node.append(shape);
    }
  }
  for (const child of source.children) {
    if (source.localName === 'defs' && child.localName !== 'clipPath') continue;
    const shape = drawing(child, prefix, budget, depth + 1);
    if (shape) node.append(shape);
  }
  return node;
}

// The same geometry is used for the raster and the moving face. Only the
// body's paint changes. Leave the eyes, transforms and clip path intact.
export function shadeBody(svg: SVGElement, prefix: string) {
  const body = svg.querySelector('.dbga-hop [fill]:not(.dbga-look *)');
  const color = body?.getAttribute('fill');
  if (!body || !color || !/^#[0-9a-f]{6}$/i.test(color)) return;
  const ns = 'http://www.w3.org/2000/svg';
  const light = document.createElementNS(ns, 'radialGradient');
  light.id = prefix + 'light';
  light.setAttribute('cx', '49%');
  light.setAttribute('cy', '47%');
  light.setAttribute('fx', '28%');
  light.setAttribute('fy', '18%');
  light.setAttribute('r', '62%');
  // Mix toward white or black only, preserving the source hue at every stop.
  const channels = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const stops = [
    [0, 0.57],
    [0.28, 0.2],
    [0.51, 0],
    [0.87, -0.21],
    [1, -0.12],
  ] as const;
  for (const [offset, amount] of stops) {
    const stop = document.createElementNS(ns, 'stop');
    const rgb = channels.map((c) =>
      Math.round(c + ((amount > 0 ? 255 : 0) - c) * Math.abs(amount))
    );
    stop.setAttribute('offset', String(offset));
    stop.setAttribute('stop-color', amount === 0 ? color : 'rgb(' + rgb.join(',') + ')');
    light.append(stop);
  }
  svg.prepend(light);
  body.setAttribute('fill', 'url(#' + light.id + ')');
}
