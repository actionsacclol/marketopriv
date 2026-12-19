// How long a clip may be (the user, 2026-12-16: "if users want to upload long videos they should be able to ... by
// default we have our 90s cap, but if they tell their kip to upload a longer video that's up to them, and their kip
// warns them"). 90 seconds is the default most, never a hard cap: a longer clip is made when the user asks, and the
// AI tells them plainly what it costs first.

/** The usual most for a clip reel and a recorded YouTube part. Going past it is the user's call. */
export const SOFT_MAX_SECONDS = 90;
/**
 * The technical ceiling (15 minutes): what this computer can do in one go. A recording is kept in memory (1 GB at
 * about 1 MB a second), an AI app gives a tool 30 minutes, a run ends after 90, and a reel is encoded in memory. A
 * longer video is recorded and posted as parts.
 */
export const HARD_MAX_SECONDS = 900;

/** What going past the default costs, for the AI to tell the user ('' at or under it). */
export function longClipWarning(seconds: number): string {
  // Whole seconds first, with a second to spare: a part asked for at 90 s stops on the first tick past the end and
  // measures 90.05-90.6 s. Rounding first also keeps 119.7 s from reading 1 min 60 s.
  const t = Math.round(seconds);
  if (!(t > SOFT_MAX_SECONDS + 1)) return '';
  const m = Math.floor(t / 60);
  const s = t % 60;
  const len = m ? `${m} min${s ? ` ${s} s` : ''}` : `${s} s`;
  return [
    `LONG CLIP (${len}, over the usual ${SOFT_MAX_SECONDS} s). Fine if the user asked for it; tell them plainly before posting:`,
    'YouTube takes a Short up to 3 minutes (longer goes up as a normal video, not a Short), and on a Short over 1 minute one copyright claim on its music or footage blocks it in every country;',
    'Instagram Reels go up to 3 minutes; X takes 2 min 20 s without Premium; TikTok up to 10 minutes;',
    'most people swipe away before the end of a long clip, so the short version usually does better.',
    `${HARD_MAX_SECONDS / 60} minutes is the most one clip can be on this computer: anything longer goes as parts.`,
    "If the user did not ask for this length, cut it to 90 s or less instead.",
  ].join(' ');
}
