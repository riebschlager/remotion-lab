/** Shared still-rendering, loop checks and contact sheets for previews and visual tests. */
import {createReadStream, existsSync} from 'node:fs';
import {mkdir, mkdtemp, readFile, rm, stat, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderMedia, renderStill, selectComposition, type RenderMediaOptions} from '@remotion/renderer';
import {PNG} from 'pngjs';
import {fill, stamp} from './pixels';
import {missingAssets} from '../../src/assets';
import type {Sketch} from '../../src/sketches/define';

export type Session = Awaited<ReturnType<typeof openSession>>;
type Composition = Awaited<ReturnType<typeof selectComposition>>;

/**
 * Collection files a sketch needs that are not on this machine. Asset media
 * is not in git, so scripts and tests ask this before bundling: a clear
 * message, or a skipped test, beats a render that cannot find its files.
 */
export const missingSketchAssets = (sketch: Sketch, inputProps: Record<string, unknown> = {},
  publicDir = path.resolve('public')) => missingAssets(
  sketch.assets(sketch.resolve({...sketch.defaultProps, ...inputProps})),
  (file) => existsSync(path.join(publicDir, file)));

const mimeTypes: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.map': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.fbx': 'application/octet-stream', '.wasm': 'application/wasm',
};

/**
 * Serve a bundle directory on its own free port. Passing a URL as serveUrl
 * stops Remotion from starting a server per render call, which races for
 * port 3000 when several renders or test files run at once.
 */
export const serveBundle = async (dir: string) => {
  const root = path.resolve(dir);
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
      let file = path.join(root, pathname);
      if (!file.startsWith(root)) throw new Error('outside the bundle');
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const {size} = await stat(file);
      const headers = {'Content-Type': mimeTypes[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*'};
      // Video elements seek with byte ranges.
      const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
      if (range) {
        const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        response.writeHead(206, {...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1});
        createReadStream(file, {start, end}).pipe(response);
        return;
      }
      response.writeHead(200, {...headers, 'Content-Length': size});
      if (request.method === 'HEAD') response.end();
      else createReadStream(file).pipe(response);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const {port} = server.address() as AddressInfo;
  return {url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((resolve) => server.close(() => resolve()))};
};

export const openSession = async ({entryPoint = path.resolve('src/index.ts'), publicDir, alias}: {
  entryPoint?: string;
  /** Folder served as public/. Defaults to the project's. */
  publicDir?: string;
  /** Module names resolved to files, for test entry points that import generated data. */
  alias?: Record<string, string>;
} = {}) => {
  const bundleDir = await mkdtemp(path.join(tmpdir(), 'remotion-lab-'));
  // Link the public folder instead of copying it: collections can be large and this bundle is temporary.
  await bundle({entryPoint, outDir: bundleDir, symlinkPublicDir: true,
    ...(publicDir ? {publicDir} : {}),
    ...(alias ? {webpackOverride: (config) => ({...config,
      resolve: {...config.resolve, alias: {...config.resolve?.alias, ...alias}}})} : {})});
  const server = await serveBundle(bundleDir);
  const serveUrl = server.url;
  const browser = await openBrowser('chrome');
  return {
    select: (id: string, inputProps: Record<string, unknown> = {}) =>
      selectComposition({serveUrl, id, inputProps, puppeteerInstance: browser}),
    still: async (composition: Composition, frame: number, output: string, scale: number) => {
      await renderStill({serveUrl, composition, inputProps: composition.props, frame, output,
        imageFormat: 'png', scale, puppeteerInstance: browser, isProduction: false});
      return PNG.sync.read(await readFile(output));
    },
    /** Encode the whole composition to a video file. */
    media: (composition: Composition, output: string,
      options: Omit<RenderMediaOptions, 'serveUrl' | 'composition' | 'inputProps' | 'outputLocation' | 'puppeteerInstance'>) =>
      renderMedia({serveUrl, composition, inputProps: composition.props, outputLocation: output,
        puppeteerInstance: browser, overwrite: true, ...options}),
    close: async () => {
      try { await browser.close({silent: true}); }
      finally {
        await server.close();
        await rm(bundleDir, {recursive: true, force: true});
      }
    },
  };
};

/** Mean absolute RGB difference of decoded pixels, normalized to 0..1. */
export const difference = (a: PNG, b: PNG) => {
  if (a.width !== b.width || a.height !== b.height) throw new Error('Cannot compare frames of different sizes');
  let sum = 0;
  for (let i = 0; i < a.data.length; i++) if (i % 4 !== 3) sum += Math.abs(a.data[i] - b.data[i]);
  return sum / (a.width * a.height * 3 * 255);
};

export type LoopReport = {
  id: string;
  width: number; height: number; fps: number; durationInFrames: number; totalBeats: number;
  /** Frame 0 rendered again after every other frame. Must be identical. */
  deterministic: boolean;
  /** Change from the last frame to frame 0. */
  seamJump: number;
  /** Average change between the frames just before and just after the seam. */
  neighborMotion: number;
  /** Largest change onto a sampled interior beat: what an intended hit looks like. */
  beatAttack: number;
  seamOk: boolean;
  rows: Array<{name: string; cells: Array<{frame: number; beat: number}>}>;
  sheet: string;
};

/**
 * Render a spread of frames from one loop, check it and lay out a contact sheet.
 *
 * The seam heuristic allows a jump at the loop point as large as ordinary
 * motion beside it or an intended hit elsewhere in the loop. It is a
 * regression aid, not a proof: look at the sheet's seam row as well.
 */
export const inspectLoop = async (session: Session, id: string, inputProps: Record<string, unknown>,
  {dir, scale = 0.2}: {dir: string; scale?: number}): Promise<LoopReport> => {
  const composition = await session.select(id, inputProps);
  const {durationInFrames: n, fps, width, height} = composition;
  const props = composition.props as {bars?: number; beatsPerBar?: number};
  const totalBeats = (props.bars ?? 4) * (props.beatsPerBar ?? 4);
  await rm(dir, {recursive: true, force: true});
  await mkdir(path.join(dir, 'frames'), {recursive: true});

  const wrap = (frame: number) => ((frame % n) + n) % n;
  const cache = new Map<number, PNG>();
  const frame = async (index: number) => {
    const f = wrap(index);
    if (!cache.has(f)) {
      cache.set(f, await session.still(composition, f, path.join(dir, 'frames', `${String(f).padStart(5, '0')}.png`), scale));
    }
    return cache.get(f)!;
  };

  const count = Math.max(1, Math.min(8, totalBeats, Math.floor(n / 2)));
  const beats = Array.from({length: count}, (_, i) => Math.floor((i * totalBeats) / count));
  // The first frame at or after each onset, which is where a zero-attack hit peaks.
  const onBeat = beats.map((beat) => wrap(Math.ceil((beat * n) / totalBeats - 1e-9)));
  const offBeat = beats.map((beat) => wrap(Math.round(((beat + 0.5) * n) / totalBeats)));
  const seam = [...new Set([-3, -2, -1, 0, 1, 2].map(wrap))];

  // Seam first, then the rest: frames must not depend on render order.
  for (const f of [...seam, ...offBeat, ...onBeat]) await frame(f);
  const attacks = [];
  for (const f of onBeat.slice(1)) attacks.push(difference(await frame(f - 1), await frame(f)));
  const repeat = await session.still(composition, 0, path.join(dir, 'frames', 'repeat-00000.png'), scale);

  const first = await frame(0);
  const seamJump = difference(await frame(n - 1), first);
  const neighborMotion = (difference(await frame(n - 2), await frame(n - 1)) + difference(first, await frame(1))) / 2;
  const beatAttack = Math.max(0, ...attacks);

  const beatOf = (f: number) => (f * totalBeats) / n;
  const rows = [
    {name: 'on the beat', cells: onBeat},
    {name: 'half a beat later', cells: offBeat},
    {name: 'across the seam', cells: seam},
  ].map((row) => ({name: row.name, cells: row.cells.map((f) => ({frame: f, beat: beatOf(f)}))}));

  const sheet = path.join(dir, 'sheet.png');
  await writeFile(sheet, PNG.sync.write(contactSheet(rows.map((row, r) => row.cells.map((cell, c) => ({
    image: cache.get(cell.frame)!, label: `F${cell.frame} B${cell.beat.toFixed(2)}`,
    // Mark the loop point between the last frame and frame 0.
    divider: r === 2 && cell.frame === 0 && c > 0,
  }))))));

  const report: LoopReport = {
    id, width, height, fps, durationInFrames: n, totalBeats,
    deterministic: difference(first, repeat) === 0,
    seamJump, neighborMotion, beatAttack,
    seamOk: seamJump <= Math.max(2 * neighborMotion, 1.25 * beatAttack) + 0.001,
    rows, sheet,
  };
  await writeFile(path.join(dir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  return report;
};

type Cell = {image: PNG; label: string; divider?: boolean};

/** Rows of labelled frames on a dark gray ground, so black frames stay visible. */
export const contactSheet = (rows: Cell[][]) => {
  const {width: w, height: h} = rows[0][0].image;
  const size = Math.max(2, Math.round(w / 110));
  const gap = size * 4;
  const strip = size * 9;
  const columns = Math.max(...rows.map((row) => row.length));
  const sheet = new PNG({width: gap + columns * (w + gap), height: gap + rows.length * (h + strip + gap)});
  fill(sheet, 0, 0, sheet.width, sheet.height, [38, 38, 44]);
  rows.forEach((row, r) => row.forEach((cell, c) => {
    const x = gap + c * (w + gap);
    const y = gap + r * (h + strip + gap);
    stamp(sheet, cell.label, x, y + size * 2, size);
    // Composite over black: transparent sketches would otherwise read as gray.
    fill(sheet, x, y + strip, w, h, [0, 0, 0]);
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const from = (py * w + px) * 4;
        const to = ((y + strip + py) * sheet.width + x + px) * 4;
        const alpha = cell.image.data[from + 3] / 255;
        for (let k = 0; k < 3; k++) sheet.data[to + k] = Math.round(cell.image.data[from + k] * alpha);
      }
    }
    if (cell.divider) fill(sheet, Math.round(x - gap / 2 - size / 2), y, size, h + strip, [255, 80, 80]);
  }));
  return sheet;
};
