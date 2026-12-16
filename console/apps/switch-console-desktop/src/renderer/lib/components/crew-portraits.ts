// Pinned, matching pairs of shaded PNGs and unshaded, sanitized Gaze
// geometry (DiceBear, CC0). No profile names or account IDs are needed.
const hosted =
  'https://raw.githubusercontent.com/affhw2/switch-for-agent-lives/e225c5394fe5d1ce4bebba569c4fe3b875e834de/assets/portraits/';
const drawings = import.meta.glob<string>('./portraits/*.svg', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const images = import.meta.glob<string>('../../../../../../../assets/portraits/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
});

export function crewPortrait(url: string) {
  if (!url.startsWith(hosted)) return;
  const key = url.slice(hosted.length).match(/^([a-f0-9]{20})\.png$/)?.[1];
  if (!key) return;
  const vector = drawings['./portraits/' + key + '.svg'];
  const image = images['../../../../../../../assets/portraits/' + key + '.png'];
  if (vector && image) return { vector, image };
}
