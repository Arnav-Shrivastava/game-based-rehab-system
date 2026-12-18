/** One line-icon style for the whole app. */
const P = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  people: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21v-1a7 7 0 0114 0v1M16 3.5a4 4 0 010 7.5M18 14a7 7 0 014 6v1',
  chart: 'M4 20V4M4 20h16M8 16l4-5 3 3 5-7',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12a7 7 0 00-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 00-2-1.2L14 3h-4l-.5 2.6a7 7 0 00-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 000 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 002 1.2L10 21h4l.5-2.6a7 7 0 002-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z',
  hand: 'M8 12V5a1.5 1.5 0 013 0v5M11 10V3.5a1.5 1.5 0 013 0V10M14 10V5a1.5 1.5 0 013 0v8M8 12V8.5a1.5 1.5 0 00-3 0V15a7 7 0 007 7 6 6 0 006-6v-5a1.5 1.5 0 00-1-1.4',
  balance: 'M12 5a2 2 0 100-4 2 2 0 000 4zM12 8v7M6 10l6-2 6 2M9 22l3-7 3 7M3 22h18',
  mind: 'M9 21v-3H7a3 3 0 01-3-3v-2l-2-1 2-4a8 8 0 0116 1c0 3-1.500 4.500-2 6l1 6M12 8v5M9.500 10.500h5',
  task: 'M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2',
  play: 'M7 4l13 8-13 8z',
  leaf: 'M5 19C4 9 10 4 20 4c0 10-5 16-15 15zM5 19l8-8',
  pause: 'M8 4v16M16 4v16',
  stop: 'M6 6h12v12H6z',
  moon: 'M20 14.500A8 8 0 019.500 4 8 8 0 1020 14.500z',
  print: 'M7 9V3h10v6M7 18H4v-8h16v8h-3M7 14h10v7H7z',
  download: 'M12 3v12M7 11l5 5 5-5M4 20h16',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20l1-5L16 4l4 4L9 19z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
  camera: 'M4 7h4l2-3h4l2 3h4v12H4zM12 16a3.500 3.500 0 100-7 3.500 3.500 0 000 7z',
  check: 'M5 13l4 4L19 7',
};
export function icon(name, size = 22) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  const attrs = { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
  for (const k in attrs) svg.setAttribute(k, attrs[k]);
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', P[name]);
  svg.append(path);
  return svg;
}
