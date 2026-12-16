const ns = 'http://www.w3.org/2000/svg';

// Clip the eye and its reflections together. The contact stroke is a sibling
// in the same gaze group, so it follows the eye but never clips itself.
export function installEyeLids(svg: SVGElement, prefix: string) {
  const cleanups: (() => void)[] = [];
  svg.querySelectorAll<SVGGElement>('.dbga-eye').forEach((eye, index) => {
    const pigment = eye.querySelector<SVGGraphicsElement>(
      'circle,ellipse,path,rect,polygon,line,polyline'
    );
    if (!pigment) return;
    const bounds = eye.getBBox();
    const paint = getComputedStyle(pigment);
    const pad = paint.stroke === 'none' ? 0 : parseFloat(paint.strokeWidth) / 2;
    const x = bounds.x - pad;
    const y = bounds.y - pad;
    const width = bounds.width + 2 * pad;
    const height = bounds.height + 2 * pad;
    if (width <= 0 || height <= 0) return;
    const ink = paint.fill === 'none' ? paint.stroke : paint.fill;
    if (ink === 'none') return;

    const defs = document.createElementNS(ns, 'defs');
    const clip = document.createElementNS(ns, 'clipPath');
    clip.id = prefix + '-lid-' + index;
    clip.setAttribute('clipPathUnits', 'userSpaceOnUse');
    const aperture = document.createElementNS(ns, 'path');
    aperture.classList.add('eye-aperture');
    aperture.setAttribute('transform', `translate(${x} ${y}) scale(${width} ${height})`);
    aperture.setAttribute('d', 'M-.2 -.3 Q.5 -.3 1.2 -.3 L1.2 1.3 Q.5 1.3 -.2 1.3 Z');
    clip.append(aperture);
    defs.append(clip);

    // A hairline that reads well in settings can disappear into a single
    // antialiased row at 26px. Keep a little ink at contact in the roster.
    const ctm = eye.getCTM();
    const unitsPerPixel = ctm ? 1 / Math.max(0.001, Math.hypot(ctm.c, ctm.d)) : 0;
    const weight = Math.min(
      0.56 * height,
      Math.max(0.2 * height, 0.17 * width, 0.88 * unitsPerPixel)
    );
    function lidLine(className: string, edge: number, control: number) {
      const line = document.createElementNS(ns, 'path');
      line.classList.add(className);
      line.setAttribute('opacity', '0');
      line.setAttribute(
        'd',
        `M${x + 0.09 * width} ${y + edge * height} Q${x + 0.5 * width} ${y + control * height} ${x + 0.91 * width} ${y + edge * height}`
      );
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', ink);
      line.setAttribute('stroke-width', String(weight));
      line.setAttribute('stroke-linecap', 'round');
      const transform = eye.getAttribute('transform');
      if (transform) line.setAttribute('transform', transform);
      return line;
    }
    const contact = lidLine('eye-contact', 0.63, 0.89);
    const smile = lidLine('eye-smile', 0.41, -0.01);
    eye.after(defs, contact, smile);
    eye.setAttribute('clip-path', `url(#${clip.id})`);
    cleanups.push(() => {
      eye.removeAttribute('clip-path');
      contact.remove();
      smile.remove();
      defs.remove();
    });
  });
  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}
