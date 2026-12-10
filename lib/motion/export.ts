import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { duration, renderFrame, type MotionSpec } from "./engine";

// Renders a MotionSpec to an MP4 in the browser, frame by frame (faster than real time on most
// phones), with WebCodecs + mp4-muxer. Falls back to real-time MediaRecorder capture where WebCodecs
// H.264 isn't available. Optional audio track (an uploaded song) is trimmed, faded and muxed in.

export interface AudioClip {
  buffer: AudioBuffer;
  /** Start offset in the source, seconds. */
  offset: number;
}

async function seekVideos(spec: MotionSpec, t: number) {
  let start = 0;
  const xfade = spec.scenes.length > 1 ? 0.6 : 0;
  for (const s of spec.scenes) {
    if (s.media instanceof HTMLVideoElement && t >= start && t <= start + s.seconds) {
      const want = (s.mediaStart ?? 0) + (t - start);
      if (Math.abs(s.media.currentTime - want) > 0.01) {
        await new Promise<void>((res) => {
          const v = s.media as HTMLVideoElement;
          const done = () => {
            v.removeEventListener("seeked", done);
            res();
          };
          v.addEventListener("seeked", done);
          v.currentTime = want;
          setTimeout(done, 400);
        });
      }
    }
    start += s.seconds - xfade;
  }
}

function audioSlice(clip: AudioClip, seconds: number, sampleRate = 48000) {
  const src = clip.buffer;
  const frames = Math.floor(seconds * sampleRate);
  const ch = Math.min(2, src.numberOfChannels);
  const out = Array.from({ length: ch }, () => new Float32Array(frames));
  const ratio = src.sampleRate / sampleRate;
  const fade = sampleRate * 0.6;
  for (let c = 0; c < ch; c++) {
    const data = src.getChannelData(c);
    for (let i = 0; i < frames; i++) {
      const j = Math.floor(clip.offset * src.sampleRate + i * ratio);
      const g = Math.min(1, i / fade, (frames - i) / fade);
      out[c][i] = (data[j] ?? 0) * g;
    }
  }
  return { out, frames, ch, sampleRate };
}

/** Loudness per video frame, 0..1 (drives the sound ring). */
export function energyCurve(clip: AudioClip, seconds: number, fps: number) {
  const src = clip.buffer;
  const data = src.getChannelData(0);
  const per = Math.floor(src.sampleRate / fps);
  const n = Math.ceil(seconds * fps);
  const raw: number[] = [];
  for (let f = 0; f < n; f++) {
    let sum = 0;
    const s0 = Math.floor(clip.offset * src.sampleRate) + f * per;
    for (let i = 0; i < per; i += 8) sum += (data[s0 + i] ?? 0) ** 2;
    raw.push(Math.sqrt(sum / (per / 8)));
  }
  const max = Math.max(...raw, 1e-4);
  let prev = 0;
  return raw.map((x) => (prev = prev * 0.6 + (x / max) * 0.4));
}

/** Finds the loudest non-overlapping windows of a track: usually the chorus / hook. */
export function bestWindows(buffer: AudioBuffer, seconds: number, count: number) {
  const data = buffer.getChannelData(0);
  const step = Math.floor(buffer.sampleRate); // 1s buckets
  const buckets: number[] = [];
  for (let i = 0; i + step <= data.length; i += step) {
    let s = 0;
    for (let k = 0; k < step; k += 32) s += data[i + k] ** 2;
    buckets.push(s);
  }
  const win = Math.round(seconds);
  const scores = buckets.map((_, i) => (i + win <= buckets.length ? buckets.slice(i, i + win).reduce((a, b) => a + b, 0) : -1));
  const picked: number[] = [];
  const order = scores.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (picked.some((p) => Math.abs(p - i) < win)) continue;
    picked.push(i);
    if (picked.length >= count) break;
  }
  return picked.sort((a, b) => a - b);
}

export async function exportMp4(spec: MotionSpec, opts: { audio?: AudioClip; onProgress?: (p: number) => void } = {}): Promise<Blob> {
  const T = duration(spec);
  const total = Math.round(T * spec.fps);
  const canvas = document.createElement("canvas");
  canvas.width = spec.w;
  canvas.height = spec.h;
  const ctx = canvas.getContext("2d")!;

  const codec = "avc1.640028";
  const canWebCodecs =
    typeof VideoEncoder !== "undefined" &&
    (await VideoEncoder.isConfigSupported({ codec, width: spec.w, height: spec.h, bitrate: 8e6, framerate: spec.fps }).then((r) => r.supported).catch(() => false));

  if (!canWebCodecs) return recordRealtime(spec, canvas, ctx, T, opts);

  let audioOk = false;
  if (opts.audio && typeof AudioEncoder !== "undefined") {
    audioOk = await AudioEncoder.isConfigSupported({ codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 })
      .then((r) => Boolean(r.supported))
      .catch(() => false);
  }
  // This browser can't encode AAC (Firefox, Chrome on Linux): record in real time instead, which
  // keeps the song. Before, the reel was exported silently without it.
  if (opts.audio && !audioOk) return recordRealtime(spec, canvas, ctx, T, opts);

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width: spec.w, height: spec.h, frameRate: spec.fps },
    ...(audioOk ? { audio: { codec: "aac", sampleRate: 48000, numberOfChannels: 2 } } : {}),
    fastStart: "in-memory",
    // AAC encoders can start a little after 0 (encoder priming); with the default "strict" the
    // muxer threw on the first audio chunk inside the encoder callback, so every reel lost its sound.
    firstTimestampBehavior: "offset",
  });

  let failed: Error | null = null;
  let audioChunks = 0;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (e) {
        failed = e as Error;
      }
    },
    error: (e) => (failed = e as Error),
  });
  enc.configure({ codec, width: spec.w, height: spec.h, bitrate: 8e6, framerate: spec.fps, latencyMode: "quality" });

  for (let i = 0; i < total; i++) {
    if (failed) throw failed;
    const t = i / spec.fps;
    await seekVideos(spec, t);
    renderFrame(ctx, spec, t);
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / spec.fps), duration: Math.round(1e6 / spec.fps) });
    enc.encode(frame, { keyFrame: i % (spec.fps * 2) === 0 });
    frame.close();
    if (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 0));
    if (i % 5 === 0) {
      opts.onProgress?.(i / total);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  await enc.flush();

  if (audioOk && opts.audio) {
    const { out, frames } = audioSlice(opts.audio, T);
    const aenc = new AudioEncoder({
      output: (c, m) => {
        try {
          muxer.addAudioChunk(c, m);
          audioChunks++;
        } catch (e) {
          failed = e as Error;
        }
      },
      error: (e) => (failed = e as Error),
    });
    aenc.configure({ codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 });
    const chunk = 4800;
    for (let i = 0; i < frames; i += chunk) {
      const n = Math.min(chunk, frames - i);
      const planar = new Float32Array(n * 2);
      planar.set(out[0].subarray(i, i + n), 0);
      planar.set((out[1] ?? out[0]).subarray(i, i + n), n);
      const ad = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / 48000) * 1e6), data: planar });
      aenc.encode(ad);
      ad.close();
    }
    await aenc.flush();
    // Never hand back a silent reel when a song was chosen.
    if (failed || audioChunks === 0) return recordRealtime(spec, canvas, ctx, T, opts);
  }
  if (failed) throw failed;
  muxer.finalize();
  opts.onProgress?.(1);
  return new Blob([muxer.target.buffer], { type: "video/mp4" });
}

async function recordRealtime(spec: MotionSpec, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, T: number, opts: { audio?: AudioClip; onProgress?: (p: number) => void }) {
  const stream = canvas.captureStream(spec.fps);
  let actx: AudioContext | null = null;
  let startAudio = () => {};
  if (opts.audio) {
    actx = new AudioContext();
    // Created after awaits, outside the tap, so browsers start it suspended (silent) unless resumed.
    await actx.resume().catch(() => {});
    const dest = actx.createMediaStreamDestination();
    const src = actx.createBufferSource();
    src.buffer = opts.audio.buffer;
    const g = actx.createGain();
    src.connect(g).connect(dest);
    dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    const a = actx;
    const clip = opts.audio;
    startAudio = () => {
      const now = a.currentTime;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(1, now + 0.6);
      g.gain.setValueAtTime(1, now + T - 0.6);
      g.gain.linearRampToValueAtTime(0, now + T);
      src.start(now, clip.offset, T);
    };
  }
  const withAudio = stream.getAudioTracks().length > 0;
  const types = withAudio
    ? ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4;codecs=avc1,opus", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
    : ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
  const type = types.find((t) => MediaRecorder.isTypeSupported(t)) ?? "video/webm";
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  rec.start(250);
  startAudio();
  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const tick = async () => {
      const t = (performance.now() - t0) / 1000;
      if (t >= T) return resolve();
      await seekVideos(spec, t);
      renderFrame(ctx, spec, t);
      opts.onProgress?.(t / T);
      requestAnimationFrame(tick);
    };
    tick();
  });
  rec.stop();
  await done;
  actx?.close();
  return new Blob(parts, { type: type.split(";")[0] });
}
