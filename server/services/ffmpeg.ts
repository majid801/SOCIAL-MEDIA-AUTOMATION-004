/**
 * FFmpeg rendering service.
 *
 * Powers the Media Studio generation pipeline:
 *   - checkHealth(): detect the ffmpeg/ffprobe binaries
 *   - renderImageMotion(): Ken-Burns zoom/pan video from a single image
 *   - synthMusic(): synthesised background music bed (no external API)
 *   - mixAudio(): voiceover + music with ducking
 *   - burnText(): burned-in caption overlay (best-effort, needs a font)
 *   - composeReel(): multi-scene slideshow + music + optional captions
 *   - probe(): media metadata (duration/dimensions)
 *
 * ffmpeg is resolved in this order: FFMPEG_PATH env -> system ffmpeg -> the
 * bundled `ffmpeg-static` binary (so the app works with zero host setup).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import ffmpegLib from 'fluent-ffmpeg';
import { config } from '../config';

let resolvedFfmpegPath = '';
let resolvedFfprobePath = '';
let staticFfmpegPath: string | null = null;

// Try to import the bundled static binary lazily so a missing optional dep
// never breaks the module.
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod: any = await import('ffmpeg-static');
  staticFfmpegPath = mod.default || mod.path || mod.ffmpegPath || null;
} catch {
  staticFfmpegPath = null;
}

function detectBinary(name: 'ffmpeg' | 'ffprobe', envVar: string, fallback: string | null): string {
  if (envVar && fs.existsSync(envVar)) return envVar;
  const found = spawnSync(name, ['-version'], { encoding: 'utf8' });
  if (found.status === 0) return name;
  if (fallback && fs.existsSync(fallback)) return fallback;
  return '';
}

function initPaths(): void {
  if (resolvedFfmpegPath) return;
  resolvedFfmpegPath = detectBinary('ffmpeg', config.ffmpegPath, staticFfmpegPath);
  // ffprobe: prefer FFPROBE_PATH, else alongside ffmpeg, else system.
  resolvedFfprobePath = detectBinary('ffprobe', config.ffprobePath,
    resolvedFfmpegPath ? resolvedFfmpegPath.replace(/ffmpeg(\.exe)?$/, 'ffprobe$1') : null);
  if (resolvedFfmpegPath) {
    (ffmpegLib as any).setFfmpegPath(resolvedFfmpegPath);
  }
  if (resolvedFfprobePath) {
    (ffmpegLib as any).setFfprobePath(resolvedFfprobePath);
  }
}

function ff(input?: string): ffmpegLib.FluentFfmpeg {
  initPaths();
  return ffmpegLib(input ? input : undefined);
}

function run(cmd: ffmpegLib.FluentFfmpeg): Promise<void> {
  return new Promise((resolve, reject) => {
    cmd.on('end', () => resolve()).on('error', (err) => reject(err));
  });
}

/** Run ffmpeg directly with an argument array (reliable for lavfi/synthesis
 *  commands where fluent-ffmpeg's no-input handling is unreliable). */
function runRaw(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    initPaths();
    if (!resolvedFfmpegPath) {
      reject(new Error('ffmpeg binary not available'));
      return;
    }
    const proc = spawn(resolvedFfmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr?.on('data', (d) => { stderr += d.toString(); });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(-400)}`));
    });
  });
}

/** Find a usable font file for drawtext (best-effort across common paths). */
function findFont(): string | null {
  const candidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
    '/Library/Fonts/Arial Bold.ttf',
    'C:/Windows/Fonts/arial.ttf',
    'C:/Windows/Fonts/arialbd.ttf',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export const ffmpegService = {
  ffmpegPath(): string {
    initPaths();
    return resolvedFfmpegPath;
  },
  ffprobePath(): string {
    initPaths();
    return resolvedFfprobePath;
  },

  async checkHealth() {
    initPaths();
    const ffmpegOk = !!resolvedFfmpegPath;
    let version = '';
    if (ffmpegOk) {
      const out = spawnSync(resolvedFfmpegPath, ['-version'], { encoding: 'utf8' });
      version = (out.stdout || '').split('\n')[0] || '';
    }
    return {
      available: ffmpegOk,
      ffmpegPath: resolvedFfmpegPath || null,
      ffprobePath: resolvedFfprobePath || null,
      version,
    };
  },

  /** Render a still image into a short motion video (Ken Burns zoom/pan). */
  async renderImageMotion(
    imagePath: string,
    outputPath: string,
    opts: { duration: number; width?: number; height?: number; zoom?: number },
  ): Promise<{ duration: number }> {
    const duration = Math.max(1, opts.duration);
    const w = opts.width || 1080;
    const h = opts.height || 1920; // default vertical (reel/short friendly)
    const z = opts.zoom ?? 1.15;
    // Zoom from 1.0 -> z across the clip, panning slightly for motion.
    const totalFrames = Math.round(duration * 30);
    const vf =
      `scale=${w}:${h}:force_original_aspect_ratio=increase,` +
      `crop=${w}:${h},` +
      `zoompan=z='min(zoom+0.0008,${z})':d=${totalFrames}:s=${w}x${h}:fps=30,` +
      `format=yuv420p`;

    await run(
      ff(imagePath)
        .videoFilters(vf)
        .outputOptions([`-t ${duration}`, '-c:v libx264', '-preset medium', '-pix_fmt yuv420p', '-movflags +faststart'])
        .output(outputPath)
        .on('start', (cmd) => console.log('[ffmpeg] renderImageMotion:', cmd)),
    );
    return { duration };
  },

  /** Synthesise a gentle background music bed using layered sine waves. */
  async synthMusic(
    outputPath: string,
    opts: { duration: number; genre?: string },
  ): Promise<{ duration: number }> {
    const duration = Math.max(1, opts.duration);
    const genre = (opts.genre || 'cinematic').toLowerCase();
    // Different base chords per genre for variety.
    const chords: Record<string, number[]> = {
      cinematic: [130.81, 196.00, 261.63],   // C3 E4 C5
      ambient: [110.00, 164.81, 220.00],     // A2 E3 A3
      cyberpunk: [146.83, 220.00, 293.66],   // D3 A3 D4
      upbeat: [196.00, 246.94, 293.66],      // G3 B3 D4
      lofi: [130.81, 196.00, 233.08],        // C3 E4 Bb4
    };
    const freqs = chords[genre] || chords.cinematic;
    const expr = freqs
      .map((f, i) => `0.12*sin(${f}*2*PI*t)`)
      .join('+');
    // Add a soft pad swell (lower octave).
    const aeval = `${expr}+0.06*sin(${freqs[0] / 2}*2*PI*t)`;
    console.log('[ffmpeg] synthMusic');
    await runRaw([
      '-f', 'lavfi', '-i', `aevalsrc=${aeval}:d=${duration}`,
      '-ac', '2', '-c:a', 'aac', '-b:a', '192k', '-t', String(duration), '-y', outputPath,
    ]);
    return { duration };
  },

  /** Mix a voiceover over music, ducking the music under the voice. */
  async mixAudio(
    voiceoverPath: string | null,
    musicPath: string,
    outputPath: string,
    opts: { duration: number; musicVolume?: number },
  ): Promise<void> {
    const duration = Math.max(1, opts.duration);
    const musicVol = opts.musicVolume ?? 0.35;
    if (voiceoverPath && fs.existsSync(voiceoverPath)) {
      // Voiceover present: duck music using sidechain compression.
      await run(
        ff()
          .input(voiceoverPath)
          .input(musicPath)
          .outputOptions([
            '-filter_complex',
            `[1:a]volume=${musicVol}[m];[0:a][m]sidechaincompress=threshold=0.05:ratio=8:attack=20:release=400[a]`,
            '-map 0:a:0?[a]', '-map', '[a]',
            '-t', String(duration), '-c:a aac', '-b:a 192k',
          ])
          .output(outputPath)
          .on('start', (cmd) => console.log('[ffmpeg] mixAudio:', cmd)),
      );
    } else {
      // No voiceover: just normalise the music bed to the target duration.
      await run(
        ff(musicPath)
          .outputOptions(['-t', String(duration), '-c:a aac', '-b:a 192k', `volume=${musicVol + 0.2}`])
          .output(outputPath)
          .on('start', (cmd) => console.log('[ffmpeg] mixAudio (music only):', cmd)),
      );
    }
  },

  /** Best-effort burned-in text overlay. Returns false if no font is available. */
  async burnText(
    videoPath: string,
    outputPath: string,
    opts: { text: string; start?: number; duration?: number; fontSize?: number; fontFile?: string },
  ): Promise<boolean> {
    const font = opts.fontFile || findFont();
    if (!font) {
      console.warn('[ffmpeg] burnText skipped: no font file found');
      return false;
    }
    const start = opts.start ?? 0;
    const dur = opts.duration ?? 6;
    const size = opts.fontSize ?? 64;
    const safeText = opts.text.replace(/'/g, "'\\''");
    const vf =
      `drawtext=fontfile='${font}':text='${safeText}':` +
      `fontcolor=white:fontsize=${size}:borderw=3:bordercolor=black@0.6:` +
      `x=(w-text_w)/2:y=h-text_h-80:enable='between(t,${start},${start + dur})'`;
    await run(
      ff(videoPath)
        .videoFilters(vf)
        .outputOptions(['-c:v libx264', '-preset medium', '-pix_fmt yuv420p', '-c:a copy'])
        .output(outputPath)
        .on('start', (cmd) => console.log('[ffmpeg] burnText:', cmd)),
    );
    return true;
  },

  /** Compose a multi-scene reel/short: image slideshow + music + captions. */
  async composeReel(
    sceneImages: string[],
    outputPath: string,
    opts: {
      duration: number;
      musicPath: string;
      voiceoverPath?: string | null;
      captions?: Array<{ text: string; start: number; duration: number }>;
      width?: number;
      height?: number;
    },
  ): Promise<{ duration: number }> {
    const duration = Math.max(1, opts.duration);
    const w = opts.width || 1080;
    const h = opts.height || 1920;
    const sceneCount = Math.max(1, sceneImages.length);
    const perScene = duration / sceneCount;

    const filterParts: string[] = [];
    // Video: scale + zoompan each scene, then concat.
    sceneImages.forEach((_, i) => {
      filterParts.push(`[${i}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},zoompan=z='min(zoom+0.0006,1.12)':d=${Math.round(perScene * 30)}:s=${w}x${h}:fps=30,setpts=PTS-STARTPTS[v${i}]`);
    });
    const concatInputs = sceneImages.map((_, i) => `[v${i}]`).join('');
    filterParts.push(`${concatInputs}concat=n=${sceneCount}:v=1:a=0[vcat]`);

    // Captions (best-effort, requires a font).
    let mapped = '[vcat]';
    const font = findFont();
    if (font && opts.captions && opts.captions.length) {
      const capParts = opts.captions.map((c) => {
        const safe = c.text.replace(/:/g, '\\:').replace(/'/g, "'\\''");
        return `drawtext=fontfile=${font}:text='${safe}':fontcolor=white:fontsize=64:borderw=3:bordercolor=black@0.6:x=(w-text_w)/2:y=h-text_h-80:enable='between(t,${c.start},${c.start + c.duration})'`;
      });
      filterParts.push(`${mapped}${capParts.join(',')}[vout]`);
      mapped = '[vout]';
    }

    // Audio: voiceover at input index sceneCount, music at sceneCount+1.
    const audioInputs: string[] = [];
    if (opts.voiceoverPath && fs.existsSync(opts.voiceoverPath)) {
      audioInputs.push(opts.voiceoverPath, opts.musicPath);
      filterParts.push(`[${sceneCount}:a]adelay=0:all=1[vo];[${sceneCount + 1}:a]volume=0.3[m];[vo][m]sidechaincompress=threshold=0.05:ratio=8:attack=20:release=400[aout]`);
    } else {
      audioInputs.push(opts.musicPath);
      filterParts.push(`[${sceneCount}:a]volume=0.5[aout]`);
    }

    const args = ['-y'];
    sceneImages.forEach((p) => args.push('-i', p));
    audioInputs.forEach((p) => args.push('-i', p));
    args.push('-filter_complex', filterParts.join(';'));
    args.push('-map', mapped);
    args.push('-map', '[aout]');
    args.push('-t', String(duration));
    args.push('-c:v', 'libx264', '-preset', 'medium', '-pix_fmt', 'yuv420p');
    args.push('-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart');
    args.push(outputPath);

    console.log('[ffmpeg] composeReel');
    await runRaw(args);
    return { duration };
  },

  /** Render a simple labelled placeholder image (graceful fallback when the
   *  image API is unreachable). Produces a real image, not a fake AI result. */
  async renderPlaceholder(
    text: string,
    outputPath: string,
    opts: { width?: number; height?: number; color?: string },
  ): Promise<void> {
    const w = opts.width || 1080;
    const h = opts.height || 1080;
    const color = opts.color || '0x1e293b';
    const font = findFont();
    if (!font) {
      console.log('[ffmpeg] renderPlaceholder (no font)');
      await runRaw([
        '-f', 'lavfi', '-i', `color=c=${color}:s=${w}x${h}:d=1`,
        '-frames:v', '1', '-y', outputPath,
      ]);
      return;
    }
    const safe = text.replace(/:/g, '\\:').replace(/'/g, "'\\''").slice(0, 60);
    const vf =
      `drawtext=fontfile='${font}':text='${safe}':fontcolor=white:fontsize=56:` +
      `borderw=2:bordercolor=black@0.5:x=(w-text_w)/2:y=(h-text_h)/2`;
    console.log('[ffmpeg] renderPlaceholder');
    await runRaw([
      '-f', 'lavfi', '-i', `color=c=${color}:s=${w}x${h}:d=1`,
      '-vf', vf, '-frames:v', '1', '-y', '-pix_fmt', 'yuv420p', outputPath,
    ]);
  },

  /** Probe a media file for duration/dimensions. */
  async probe(filePath: string): Promise<{ duration?: number; width?: number; height?: number }> {
    initPaths();
    return new Promise((resolve) => {
      if (!resolvedFfprobePath) {
        resolve({});
        return;
      }
      ffmpegLib.ffprobe(filePath, (err, data) => {
        if (err || !data) {
          resolve({});
          return;
        }
        resolve({
          duration: data.format?.duration ? parseFloat(data.format.duration) : undefined,
          width: data.streams?.find((s) => s.codec_type === 'video')?.width,
          height: data.streams?.find((s) => s.codec_type === 'video')?.height,
        });
      });
    });
  },

  /** Concatenate multiple video files into one. */
  async concatVideos(inputs: string[], outputPath: string): Promise<void> {
    const listFile = path.join(config.storageDir, 'temp', `concat-${Date.now()}.txt`);
    fs.mkdirSync(path.dirname(listFile), { recursive: true });
    const content = inputs.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n');
    fs.writeFileSync(listFile, content, 'utf8');
    console.log('[ffmpeg] concatVideos');
    await runRaw(['-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', '-movflags', '+faststart', '-y', outputPath]);
    fs.unlinkSync(listFile);
  },
};
