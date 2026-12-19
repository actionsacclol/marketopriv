import { MAX_SLIDES, SHAPE_SIZE, type McpToolCall, type McpToolResult, type StillShape } from '@shared/types';
import { recordScreen } from './recorder';
import { elVoiceNote, hasSound, isVoiced, slideTimes, storyBeats, str, timingFor } from '@shared/presets';

const SILENT_NOTE = ' WARNING: this reel has no sound at all (no voice, no music). Silent videos do badly on TikTok, Shorts and Reels: make it a story reel (voiced, with sound effects and music) unless the user asked for a silent one.';
import { reelById, renderReel, useApp } from '../state/store';
import { renderStills, stillNote } from './export';
import { ensureVoiceover, takeVoiceNotes } from './voice';
import { takeSoundNotes } from './media';
import { addReferenceVideo } from './refAnalyze';
import { addDocument } from './fileImport';
import { profileLine } from '@shared/refStyle';
import { CLIP_ORIGIN_LABEL } from '@shared/clipping';
import { longClipWarning } from '@shared/lengths';
import { saveClip } from './clipSave';
import { findFaces, steadyFace, type Face } from './face';
import { renderThumbnail } from './thumbnail';
import { faceMoments, renderCover, type CoverInfo } from './cover';
import { cleanCover, coverDefaults } from '@shared/covers';
import type { ReelCover } from '@shared/types';
import { renderKipClip, type KipArt } from './kip';

// The renderer half of the MCP tools: anything that needs a canvas or the
// encoder. Called by main through window.marketo.mcp.serve.

export async function runAgentTool(call: McpToolCall, progress: (fraction: number, message: string) => void): Promise<McpToolResult> {
  if (call.tool === 'add_reference_video') {
    const a = (call.args ?? {}) as { path: string; name?: string; notes?: string };
    if (call.client !== 'Kip') useApp.getState().go('research');
    const r = await addReferenceVideo(a.path, { name: a.name, notes: a.notes, transcribe: true }, (ratio, phase) => progress(ratio, `Reading the video (${phase})`));
    return { ok: true, text: `Added reference video "${r.name}" (${r.id}): ${profileLine(r.profile)}${r.transcript ? ', with what is said in it' : ''}.\nget_reference_video shows it in full, with pictures to look at. Then create_reel with like: "${r.id}".` };
  }

  if (call.tool === 'add_document') {
    const a = (call.args ?? {}) as { path: string; name?: string };
    const x = await addDocument(String(a.path ?? ''), { name: a.name }, (ratio, phase) => progress(ratio, `Reading the file (${phase})`));
    return { ok: true, text: `Kept ${x.kind === 'image' ? 'the picture' : 'the document'} "${x.name}" (${x.id}${x.kind === 'image' ? '' : `, ${x.words.toLocaleString('en-US')} words`}). get_document with doc "${x.id}" reads it; save_style docs can carry it.` };
  }

  if (call.tool === 'save_clip') {
    const a = (call.args ?? {}) as { url: string; start?: number; seconds?: number };
    const r = await saveClip(String(a.url ?? ''), progress, { start: a.start, seconds: a.seconds });
    const f = r.frames.map((x) => `${x.t}s`).join(', ');
    const words = r.captions.split('\n').filter(Boolean).length;
    return {
      ok: true,
      text: [
        ...[longClipWarning(r.seconds)].filter(Boolean),
        ...(r.repeats.length ? [`SAME MOMENT: ${r.repeats.join('; ')}. Do not make a second reel of it: find_clips and save_clip another moment, unless the user asked for this one.`] : []),
        `Saved "${r.title || 'clip'}" by ${r.channel} on ${CLIP_ORIGIN_LABEL[r.site]} (${r.seconds.toFixed(1)}s, ${r.size.w}x${r.size.h}) → ${r.path}`,
        r.site === 'youtube' ? `Source: ${r.url} (the file starts at that point of the video)` : `Source: ${r.url}`,
        r.captions
          ? `Captions (${r.language || 'speech'}, ${words} lines, "start | text", seconds from the clip's start; a line with only a time clears the caption during a pause, keep those; when the reel starts later, take the lines in its span and subtract its start):\n${r.captions}`
          : 'Captions: no speech found in it. Write a few short captions about what happens, or pick another clip.',
        `Frames at ${f} (whole frame, ${r.size.w}x${r.size.h}): find the streamer's webcam and give cam as "x,y,w,h" fractions of the frame (x,y = its top-left corner). No webcam: leave cam empty. Words already on the video (the stream's own live captions, often near the bottom): leave captions empty, or set game so they are left out.`,
        `Next: create_reel preset clip with video = that path, source = ${r.url}, fit split, cam, game, sound true, zoom false, start/seconds on the best part, headline, captions. Name ${r.channel} in the post caption. Only the clip: no end card, logo, link or plug unless the user asked.`,
      ].join('\n\n'),
      images: r.frames.map((x) => ({ data: x.data, mimeType: 'image/png' })),
    };
  }

  // The hub's own clip maker (Setup > No AI clips, electron/autoClips.ts): the clip saved and captioned as for an
  // AI, and where an AI would look at the frames for the webcam, the face that stays in one place across them.
  if (call.tool === 'auto_clip') {
    const a = (call.args ?? {}) as { url: string };
    const r = await saveClip(String(a.url ?? ''), (f, m) => progress(f * 0.95, m));
    progress(0.96, 'Finding the streamer');
    const moments: Face[][] = [];
    for (const fr of r.frames) {
      const img = new Image();
      img.src = `data:image/png;base64,${fr.data}`;
      const ok = await img.decode().then(() => true, () => false);
      moments.push(ok ? await findFaces(img, undefined, true) : []);
    }
    const { frames: _frames, ...rest } = r;
    return { ok: true, text: JSON.stringify({ ...rest, face: steadyFace(moments) }) };
  }

  if (call.tool === 'record_screen') {
    const a = (call.args ?? {}) as { window: string; seconds?: number; launch?: string; name?: string };
    const r = await recordScreen({ window: a.window, seconds: a.seconds ?? 15, launch: a.launch, name: a.name }, progress);
    return {
      ok: true,
      text: `Recorded ${r.seconds}s of "${r.window}" → ${r.path}\nUse it in a story reel: update_reel fields.video = that path, then screen beats (visual screen, a = the second to start at, optionally "@x,y x2" to zoom in on a spot, b = a callout). Frames below at ${r.frames.map((f) => `${f.t}s`).join(', ')}.`,
      images: r.frames.map((f) => ({ data: f.data, mimeType: 'image/png' })),
    };
  }

  if (call.tool === 'render_thumbnail') {
    const id = String((call.args as { id?: string })?.id ?? '');
    const v = (useApp.getState().db?.longVideos ?? []).find((x) => x.id === id);
    if (!v) return { ok: false, text: `No long video "${id}". list_long_videos shows them.` };
    if (call.client !== 'Kip') useApp.getState().go('long');
    progress(0.2, 'Drawing the thumbnail');
    const png = await renderThumbnail(v);
    const r = await window.marketo.render.saveLongThumb(v.id, png);
    if (!r.ok || !r.data) return { ok: false, text: r.message ?? 'Saving the thumbnail failed.' };
    return { ok: true, text: `Saved the thumbnail of "${v.title}" (1280x720) → ${r.data}. Look at it: the words must read at phone size; change thumbnail_text / thumbnail_bg / thumbnail_side with save_long_video and render again if not.`, images: [{ data: png, mimeType: 'image/png' }] };
  }

  if (call.tool === 'render_kip') {
    const a = (call.args ?? {}) as { id?: string; sections?: number[]; art?: KipArt; redo?: boolean };
    const v = (useApp.getState().db?.longVideos ?? []).find((x) => x.id === a.id);
    if (!v) return { ok: false, text: `No long video "${a.id}". list_long_videos shows them.` };
    const want = (a.sections?.length ? a.sections.map((n) => n - 1) : v.sections.map((_, i) => i)).filter((i) => v.sections[i]);
    const todo = want.filter((i) => v.sections[i].audio && (a.redo || a.sections?.length || !v.sections[i].kipVideo));
    if (!todo.length) return { ok: true, text: want.some((i) => !v.sections[i].audio) ? 'Those sections have no narration yet: narrate_long_video first.' : 'Every section already has its Kip clip (redo: true renders them again).' };
    if (call.client !== 'Kip') useApp.getState().go('long');
    const accent = '#a855f7';
    const color = '#8B5CF6';
    const lines: string[] = [];
    for (let k = 0; k < todo.length; k++) {
      const i = todo[k];
      const s = v.sections[i];
      const r = await renderKipClip({ section: s, index: i, count: v.sections.length, art: a.art ?? '3d', color, accent, audioUrl: window.marketo.app.mediaUrl(s.audio!), onProgress: (u) => progress((k + u) / todo.length, `Kip, section ${i + 1} (${s.heading})`) });
      const saved = await window.marketo.render.saveLongFile(v.id, `Kip ${String(i + 1).padStart(2, '0')} ${s.heading}.mp4`, r.data, i);
      if (!saved.ok || !saved.data) return { ok: false, text: saved.message ?? 'Saving the Kip clip failed.' };
      lines.push(`${i + 1}. ${s.heading}: ${r.seconds}s, moves ${s.kip || 'automatic'} → ${saved.data}`);
    }
    return { ok: true, text: `Rendered Kip for ${todo.length} section${todo.length === 1 ? '' : 's'} (720x1280, green screen #00d800):\n${lines.join('\n')}\nIn the edit: a new video track added last (it draws in front), each clip at its section's start, chroma_key on, scale about 0.55, pos_y 0.22, pos_x -0.4 (bottom-left) beside a key-points panel or 0.4 (bottom-right) otherwise. Text and shapes draw over video, so no full-screen shape may cover him: check with preview_frames.` };
  }

  const args = (call.args ?? {}) as { id?: string; times?: number[]; scale?: number; shape?: StillShape; t?: number };
  let reel = reelById(args.id ?? null);
  if (!reel) return { ok: false, text: `No reel "${args.id}".` };
  if (call.tool === 'preview_reel') reel = await ensureVoiceover(reel, (s) => progress(0, s));
  const timing = timingFor(reel.preset, reel.fields);

  if (call.tool === 'preview_reel') {
    const stills = await renderStills(reel, args.times, args.scale ?? 0.35, args.shape);
    const f = reel.fields;
    const el = isVoiced(reel.preset) && f.voiceover === true ? elVoiceNote(storyBeats(f), String(f.voice ?? '')) : '';
    return {
      ok: true,
      text: `${reel.title} (${reel.preset}, ${timing.total.toFixed(1)}s; body ${timing.body.toFixed(1)}s + end card ${timing.cta}s).${el ? ` ${el}${el.startsWith('No narration') ? ' Timing is estimated from the text and can shift a little at render.' : ''}` : ''} Frames at ${stills.map((s) => `${s.t}s`).join(', ')}:${hasSound(reel.preset, reel.fields) ? '' : SILENT_NOTE}${await stillNote(reel)}`,
      images: stills.map((s) => ({ data: s.data, mimeType: 'image/png' })),
    };
  }

  if (call.tool === 'render_image') {
    reel = await ensureVoiceover(reel, (s) => progress(0, s));
    const shape = args.shape ?? 'square';
    const [still] = await renderStills(reel, [args.t ?? 1.5], 1, shape);
    const r = await window.marketo.render.saveImage(reel.id, still.data, still.t, shape);
    if (!r.ok || !r.data) return { ok: false, text: r.message ?? 'Saving the image failed.' };
    return { ok: true, text: `Saved the ${shape} frame at ${still.t}s of "${reel.title}" → ${r.data}`, images: [{ data: (await renderStills(reel, [still.t], 0.35, shape))[0].data, mimeType: 'image/png' }] };
  }

  if (call.tool === 'render_cover') {
    const a = (call.args ?? {}) as Partial<ReelCover>;
    const old = reel.cover;
    // The opening has landed by about 1s; a cover made before keeps its own frame. A stream clip starts as a face cover.
    let want = cleanCover({ ...coverDefaults(reel), ...old, ...Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined)), t: a.t ?? old?.t ?? Math.min(1.2, timing.body / 2), path: undefined, at: undefined }, timing.total);
    if (!want.text && want.look !== 'frame') return { ok: false, text: 'A cover needs its words: text with 2-5 words (one in *stars*), or look "frame" for the frame alone.' };
    progress(0.2, 'Drawing the cover');
    // A face cover with no moment chosen: the clip's loudest moments are looked at and the first with a face is used.
    // One with nowhere to look marked (no focus, no webcam area): the same moments say which face is the streamer.
    const noTime = a.t === undefined && old?.t === undefined;
    const noArea = !want.focus && !str(reel.fields, 'cam').trim();
    const moments = want.look === 'face' && !want.bg && (noTime || noArea) ? await faceMoments(reel, want).catch(() => null) : null;
    if (moments) want = cleanCover({ ...want, ...(noTime ? { t: moments.t } : {}), ...(moments.focus ? { focus: moments.focus } : {}) }, timing.total);
    const info: CoverInfo = {};
    const png = await renderCover(reel, want, 1, info);
    const saved = await window.marketo.render.saveCover(reel.id, png, want);
    if (!saved.ok || !saved.data) return { ok: false, text: saved.message ?? 'Saving the cover failed.' };
    const small = await renderCover(reel, want, 0.3);
    const head = `Saved the cover of "${reel.title}" (1080x1920, frame at ${want.t}s, ${want.look}${want.text ? `, "${want.text}"` : ''}) → ${saved.data}`;
    const again = 'browser_attach_reel says how to set it on each platform.';
    if (want.look !== 'face')
      return {
        ok: true,
        text: `${head}\nLook at it: the words read at grid-tile size, nothing important under them, and it makes people want the video without giving it away. Not right: render_cover again with other words, t, look or place. ${again}`,
        images: [{ data: small, mimeType: 'image/png' }],
      };
    const noFace = info.face
      ? ''
      : `\nNo face was found in this frame, so it shows the middle of ${want.focus ? 'the focus area' : str(reel.fields, 'cam') ? 'the webcam area' : 'the frame'}. If there is a person: another t (they may be out of view at this second), or focus = "x,y,w,h" around them (fractions of the clip's video).`;
    const shots = moments ? `Second picture: the same shot at ${moments.times.map((x, i) => `${x}s${moments.withFace[i] ? '' : ' (no face found)'}`).join(', ')}.` : '';
    const who = moments?.focus
      ? `\nThe reel marks no webcam area, so the face that stays in one place across the clip was taken as the streamer (focus "${moments.focus}", kept for this cover). Someone else, or part of the game in the picture: render_cover again with focus = "x,y,w,h" around the right person, and set cam on the reel.`
      : '';
    const picked = !moments
      ? ''
      : noTime
        ? `${who}\nThe moment was picked for you: ${moments.loud ? 'the loudest moment of the clip with a face in view' : 'the clip has no sound to go by, so an evenly spaced moment with a face in view'}. ${shots} A stronger face in one of them (mouth open, eyes wide, laughing, hands on the head): render_cover again with that t.`
        : `${who}\n${shots}`;
    return {
      ok: true,
      text: `${head}${noFace}${picked}\nLook at it the size of a grid tile: the face fills the cover and shows a reaction, the words read at a glance and are not on the face (place top or bottom moves both). A blank face or a blink: another t. ${again}`,
      images: [{ data: small, mimeType: 'image/png' }, ...(moments ? [{ data: moments.strip, mimeType: 'image/png' }] : [])],
    };
  }

  if (call.tool === 'render_slides') {
    const shape = args.shape ?? 'portrait';
    // A voiced reel's beats are as long as their lines: the voice comes first so each picture is taken at the right moment.
    if (reel.fields.voiceover === true) reel = await ensureVoiceover(reel, (s) => progress(0, s));
    const own = slideTimes(reel.preset, reel.fields);
    const times = (args.times?.length ? args.times : own).slice(0, MAX_SLIDES);
    if (!times.length) return { ok: false, text: `A ${reel.preset} reel has no slides of its own: pass times (the seconds to save, 2 to ${MAX_SLIDES}; preview_reel helps pick them), or make the slideshow with preset slides.` };
    if (times.length < 2) return { ok: false, text: 'A slideshow is at least 2 pictures. One picture is render_image.' };
    progress(0.1, 'Drawing the slides');
    const stills = await renderStills(reel, times, 1, shape, true);
    const saved = await window.marketo.render.saveSlides(reel.id, stills.map((s) => s.data), shape);
    if (!saved.ok || !saved.data) return { ok: false, text: saved.message ?? 'Saving the slides failed.' };
    const size = SHAPE_SIZE[shape];
    const cut = !args.times?.length && own.length > MAX_SLIDES ? ` Only the first ${MAX_SLIDES} of its ${own.length} slides were saved: a photo post takes ${MAX_SLIDES} here, so shorten it or pass times.` : '';
    // Small copies to look at: every slide has to read at phone size.
    const small = await renderStills(reel, times, 0.3, shape);
    return {
      ok: true,
      text: `Saved ${saved.data.length} slides of "${reel.title}" (${shape}, ${size.w}x${size.h}) → ${saved.data[0].replace(/[\\/][^\\/]+$/, '')}\n${saved.data.map((p, i) => `${i + 1}. ${p}`).join('\n')}${cut}\nLook at them below: each slide one idea, the words big enough to read on a phone, nothing cut off. Then browser_attach_slides with this reel's id and the platform puts them all into its composer as one photo post. Shapes: portrait for Instagram, Threads, Facebook and X (up to 4 there); vertical for TikTok (save that shape too before attaching there).`,
      images: small.map((s) => ({ data: s.data, mimeType: 'image/png' })),
    };
  }

  if (call.tool === 'render_reel') {
    if (call.client !== 'Kip') useApp.getState().go('studio', reel.id);
    const t0 = performance.now();
    // Only this render's sound notes (a render from the hub's own buttons left its notes there).
    takeSoundNotes();
    const r = await renderReel(reel, (ratio, phase) => progress(ratio, `Rendering${args.shape === 'square' ? ' the square version' : ''} (${phase})`), args.shape === 'square' ? 'square' : 'vertical');
    const voiceNotes = takeVoiceNotes();
    const soundNotes = takeSoundNotes();
    const mute = hasSound(reel.preset, reel.fields) ? '' : SILENT_NOTE;
    return { ok: true, text: `Rendered ${args.shape === 'square' ? 'the square (X) version of ' : ''}"${reel.title}" → ${r.path} (${r.seconds.toFixed(1)}s, ${(r.bytes / 1e6).toFixed(1)} MB, took ${((performance.now() - t0) / 1000).toFixed(1)}s).${voiceNotes.length ? `\nVoice: ${voiceNotes.join(' ')}` : ''}${soundNotes.length ? `\nSOUND: ${soundNotes.join(' ')}` : ''}${mute}${await stillNote(reelById(reel.id) ?? reel)}` };
  }

  return { ok: false, text: `The renderer doesn't handle ${call.tool}.` };
}
