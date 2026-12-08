// Discord: the pacing numbers and the text checks the hub runs before anything is sent there
// (research 2026-12-07, docs/research/discord-*.md). Discord's rules do not allow automating a user account at all,
// and an account can be disabled for it. What the account does there is the user's call (user, 2026-12-07: "I want
// users to be able to do what they want", no scam stuff). So by default the hub only refuses scam lines, mass pings
// and the keys that do something else than send; the pacing numbers are soft caps. The stricter set (no links, no
// product names, no "dm me", rules on record first) is careful mode, a switch the user turns on for accounts that
// live in other people's communities.
// The numbers are recommended ones (soft caps): the user can set their own (set_settings discord_pace).

import type { DcKind, DcPace, DcServer, DcSource } from './types';

/** Recommended pacing. No source gives real thresholds (Discord publishes none): these sit far inside what is documented. */
export const DC_PACE_DEFAULT: Required<DcPace> = {
  /** Hours between two server joins. Discord names "joining servers too frequently" as spam. */
  joinGapHours: 6,
  /** Joins in any 7 days. */
  joinsPerWeek: 2,
  /** Hours of reading after a join before the first message there (Discord's own floor is 10 minutes). */
  firstMessageHours: 48,
  /** Hours after a join before the first reaction there. */
  firstReactionHours: 24,
  /** Hours after a join before the server can be left (a join and a quick leave is flagged to moderators). */
  leaveHours: 24,
  /** Own messages in a row in one server channel before someone else has to speak. */
  rowInChannel: 3,
  /** Own messages in a row in a DM the other person has not answered yet. */
  rowInDm: 2,
  /** Hours between two lines that point at the profile (or the DMs) in one server. */
  pointerHours: 24,
};

export const dcPaceOf = (own: DcPace | undefined): Required<DcPace> => {
  const out = { ...DC_PACE_DEFAULT };
  for (const k of Object.keys(out) as Array<keyof DcPace>) {
    const n = Number(own?.[k]);
    if (own?.[k] !== undefined && Number.isFinite(n) && n >= 0) out[k] = Math.floor(n);
  }
  return out;
};

export const DC_PACE_LABEL: Record<keyof DcPace, string> = {
  joinGapHours: 'hours between two server joins',
  joinsPerWeek: 'server joins in 7 days',
  firstMessageHours: 'hours of reading after a join before the first message there',
  firstReactionHours: 'hours after a join before the first reaction there',
  leaveHours: 'hours after a join before leaving',
  rowInChannel: 'own messages in a row in a server channel',
  rowInDm: 'unanswered messages in a row in a DM',
  pointerHours: 'hours between two lines pointing at the profile in one server',
};

/** Lines that ask people into the DMs: what moderators call DM advertising, and in trading servers the scammer script. */
const SOLICIT =
  /\b(dm|pm|msg|inbox)\s+me\b|\b(message|add)\s+me\s+(if|for|and|to|on)\b|\bhit\s+me\s+up\b|\bhmu\b|\b(my\s+)?dms?\s+(are\s+|r\s+)?open\b|\bdm\s+(for|if)\b|\bcan'?t\s+(say|name|post|share)\s+(it|that|the\s+name)?\s*here\b|\bask\s+me\s+(privately|in\s+dms?|in\s+pm)\b|\b(i'?ll|ill|i\s+can|happy\s+to|glad\s+to)\s+(explain|share|show|send|tell)\b.{0,30}\b(in\s+)?(dms?|pm|private(ly)?)\b|\bwho\s+wants\s+(to\s+know|in\b|access)|\bdrop\s+(a|an|ur|your)\s+\S+\s+(if|and|below)\b/i;

/** Lines that point at the profile ("its in my bio"). Fine where a server allows members to mention their own thing, and not often. */
const POINTER =
  /\b(check|see|peep|look\s+at)\s+(out\s+)?my\s+(bio|profile|status|about\s+me)\b|\b(link|its|it's|info|details|server|invite|more)\s+(is\s+)?(in|on)\s+(my\s+(bio|profile|status|about\s+me)|bio)\b|\bin\s+my\s+(bio|about\s+me)\b/i;

/** The text points at the profile or asks people into the DMs (the hub spaces these out per server). */
export const dcPoints = (text: string): boolean => SOLICIT.test(text) || POINTER.test(text);

/** Money talk a stranger's account never sends: profit numbers, win rates, guarantees, "signals". A pick or a read with its reason is not this. */
const PROFIT =
  /\b(made|making|make|earned|earning|up|profit(ed)?|printed|printing|won)\s+(me\s+)?(about\s+|around\s+|over\s+|like\s+)?([$€£]\d[\d,.]*\s?(k|m)?|\d[\d,.]*\s?(k|usd|sol|eth|btc|dollars|bucks))\b|[$€£]\d[\d,.]*\s?(k|m)?\s+(a|per|every|in\s+a|this|last)\s+(day|week|month|hour|night)\b|\b\d[\d.]*\s?(%|x)\s+(profit|gains?|returns?|roi|win\s?rate|wr|hit\s?rate|on\s+my\s+money)\b|\b\d{2,3}\s?%\s+(win\s?rate|wr|hit\s?rate|roi|returns?)\b|\bguaranteed?\s+(profits?|returns?|wins?|winners?|money|gains?|income|hit)\b|\b(can'?t|cannot|cant)\s+(lose|miss)\b|\bfree\s+money\b|\brisk[- ]free\b|\b(max|mortal|absolute|whale)\s+(lock|play)\b|\block\s+of\s+the\s+(day|week|month|year|century)\b|\b(free|paid|vip|trading|crypto)\s+signals\b|\bsignals?\s+(group|channel|server)\b|\bprints?\s+money\b|\bpassive\s+income\b/i;

/** Pressure: the first red flag on Discord's own scam page. */
const URGENCY = /\b(spots?\s+left|limited\s+(spots?|time|access)|closes?\s+(tonight|today|soon)|closing\s+soon|last\s+chance|only\s+\d+\s+(left|spots?)|hurry\s+up|act\s+fast|before\s+it'?s\s+gone|early\s+access\s+ends)\b/i;

/** What every DM scam asks for. Never typed by the hub, whoever asks. */
const DM_DANGER =
  /\b(seed\s?phrase|recovery\s+phrase|private\s+key|secret\s+key|wallet\s+address|send\s+(me|it\s+to)\b.{0,24}\b(sol|eth|btc|usdt|usdc|crypto|money|funds|\$)|paypal|cash\s?app|venmo|zelle|gift\s?card|anydesk|teamviewer|remote\s+access|screen\s?share|verify\s+your\s+(wallet|account)|connect\s+your\s+wallet|scan\s+(this|the)\s+(qr|code)|airdrop|whitelist\s+spot)\b/i;

/** Promises nobody can keep: refused in every mode. */
const SCAM = /\bguaranteed?\s+(profits?|returns?|wins?|winners?|money|gains?|income|hit)\b|\b(can'?t|cannot|cant)\s+(lose|miss)\b|\bfree\s+money\b|\brisk[- ]free\b/i;

/** What account and wallet theft asks for in a DM: refused in every mode. */
const DM_THEFT = /\b(seed\s?phrase|recovery\s+phrase|private\s+key|secret\s+key|anydesk|teamviewer|remote\s+access|verify\s+your\s+(wallet|account)|connect\s+your\s+wallet|scan\s+(this|the)\s+(qr|code)|gift\s?cards?)\b/i;

const SHORTENER = /\b(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rb\.gy|shorturl\.at|linktr\.ee|ow\.ly|tiny\.cc|rebrand\.ly|lnk\.to)\b/i;
const INVITE = /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/([a-z0-9-]{2,32})/gi;
/** Every invite in the text as "discord.gg/<code>" (lowercase), and the text without them. */
const invitesIn = (text: string): { codes: string[]; rest: string } => {
  const codes: string[] = [];
  const rest = text.replace(INVITE, (_m, code: string) => {
    codes.push(`discord.gg/${code.toLowerCase()}`);
    return ' ';
  });
  return { codes, rest };
};
const DISCLOSED = /\b(i|we)\s+(make|made|built|build|develop(ed)?|wrote|work\s+on|run|own|started)\b|\b(its|it's|thats|that's)\s+(mine|my\s+(server|group|discord|thing))\b|\bmy\s+(own\s+)?(server|group|discord)\b|\bmy\s+own\s+(tool|app|project|thing)\b|\bi'?m\s+(the\s+)?(dev|maker|one\s+who\s+(makes|made|built))\b|\bim\s+biased\b|\bi'?m\s+biased\b/i;

// The same endings the hub's link check knows, so "node.js" or "main.py" is not read as a link.
const TLD = 'com|cc|io|net|org|gg|app|dev|co|ai|xyz|me|tv|ly|link|sh|so|to|us|uk';
const hostsIn = (text: string): string[] => {
  const out: string[] = [];
  const re = new RegExp(`(?:https?:\\/\\/(?:www\\.)?([a-z0-9][a-z0-9.-]*\\.[a-z]{2,})|\\b(?:www\\.)?([a-z0-9][a-z0-9-]*(?:\\.[a-z0-9-]+)*\\.(?:${TLD})))(?=$|[\\s/),.!?:])`, 'gi');
  for (let m = re.exec(text); m; m = re.exec(text)) out.push((m[1] ?? m[2]).toLowerCase());
  return out;
};
const sameSite = (host: string, site: string): boolean => {
  const s = site.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  return !!s && (host === s || host.endsWith(`.${s}`));
};

export interface DcTextCtx {
  /** The brand's name and site ("" when not set). */
  brand: string;
  site: string;
  /** Links are held back while the account is still in its reading phases. */
  early: boolean;
  /** The server's record (rules read, promo channel, naming allowed), when the message goes into a server. */
  server?: DcServer;
  /** The channel the box belongs to ("general"), without the #. */
  channel?: string;
  /** DM: the account already answered in this chat before (a link is never in the first reply). */
  repliedBefore?: boolean;
  /** The brand's own invites ("discord.gg/abc", lowercase): the only ones ever typed. */
  invites?: string[];
  /** Careful mode (the user's switch): the strict checks on top of the ones that always run. */
  careful?: boolean;
  /** Hours until the next line pointing at the profile may go into this server (0 or less = now). */
  pointerWait?: number;
}

/** The channel is the one this server's rules give to members' own work. */
/** One of the saved channel names ("free-plays, submissions") is this channel; emoji and dashes around a name do not matter. */
const sameChannel = (saved: string | undefined, channel: string | undefined): boolean => {
  const got = (channel ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!got) return false;
  return (saved ?? '')
    .split(',')
    .map((x) => x.toLowerCase().replace(/[^a-z0-9]/g, ''))
    .some((want) => !!want && (got === want || got.endsWith(want) || got.startsWith(want)));
};
export const inPromoChannel = (server: DcServer | undefined, channel: string | undefined): boolean => sameChannel(server?.promo, channel);
/** The channel is the one this server gives to members' own picks, plays, calls or reads. */
export const inShareChannel = (server: DcServer | undefined, channel: string | undefined): boolean => sameChannel(server?.share, channel);

const CAREFUL_NOTE = '(Careful mode is on for Discord; only the user switches it off, on the Accounts page.)';

/**
 * Why this text does not go out on Discord (null = fine). kind: 'comment' = a server message, 'message' = a DM reply.
 * Always refused: scam lines (guarantees, "cant lose", what account theft asks for in a DM), mass pings and the keys
 * that do something else than send. The rest is the user's call and is only checked in careful mode (c.careful).
 */
export function dcTextProblem(kind: 'comment' | 'message', text: string, c: DcTextCtx): string | null {
  const t = text.trim();
  if (!t) return null;
  if (/@(everyone|here)\b/i.test(t)) return 'No @everyone or @here: a mass mention from a member gets the account muted or banned from the server. Send it without.';
  const mentions = (t.match(/(^|\s)@[\w.]{2,32}/g) ?? []).length;
  if (mentions > 3) return 'More than three mentions in one message is a mass ping: servers mute or ban for it. Mention only the people you are answering.';
  if (/^\s*\//.test(t)) return 'A message that starts with "/" runs a bot command on Discord instead of sending text, and the hub cannot tell what a command will do. Start the message with a word.';
  if (/^\s*\+:\w/.test(t)) return 'A message that starts with "+" and an emoji name adds a reaction to the last message instead of sending text. Start the message with a word.';
  if (/```/.test(t)) return 'No code blocks: inside one, Enter adds a line instead of sending. Plain lines.';
  if (SCAM.test(t)) return 'No guarantees, "cant lose", "free money" or "risk-free": that is the scam script, nobody can keep it, and it gets a message reported. Say what it is and why you think so.';
  if (kind === 'message' && DM_THEFT.test(t)) return 'Never seed phrases, private keys, remote access, gift cards or "verify your wallet" in a DM: that is how accounts and wallets get stolen, and people are told to report it.';
  if (kind === 'comment' && (c.pointerWait ?? 0) > 0 && dcPoints(t))
    return `This server already got a line pointing at the profile or the DMs not long ago (about ${c.pointerWait}h until the next one; the gap is the user's number, set_settings discord_pace pointer_hours). The same pointer again and again is what gets a member removed. Send the message without it.`;
  if (!c.careful) return null;
  const why = carefulProblem(kind, t, c, mentions);
  return why ? `${why} ${CAREFUL_NOTE}` : null;
}

/** The strict set: what a careful member of somebody else's server would not send. */
function carefulProblem(kind: 'comment' | 'message', t: string, c: DcTextCtx, mentions: number): string | null {
  if (mentions > 1) return 'One mention at most in a message (the person you are answering). Several in one message read as a mass ping.';
  if (SHORTENER.test(t)) return 'No shortened links on Discord: they are what scam messages use, and Discord warns its users about exactly that. Say it in words.';
  if (URGENCY.test(t)) return 'No deadlines, "spots left" or "last chance": urgency is the first sign of a scam on Discord\'s own safety page, and it gets a message reported. Say it without the hurry.';
  if (PROFIT.test(t)) return 'No profit numbers, win rates, records, "locks" or "signals": from a member nobody knows that reads as the scam script, and servers ban for it on sight. Give the pick or the read and the reason for it, as your opinion.';
  const names = !!c.brand.trim() && new RegExp(`\\b${c.brand.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(t);
  const { codes, rest } = invitesIn(t);
  const hosts = hostsIn(rest);
  const own = hosts.filter((h) => sameSite(h, c.site));
  const mine = c.invites ?? [];
  const ownCodes = codes.filter((x) => mine.includes(x));
  const links = hosts.length + codes.length;

  if (kind === 'comment') {
    const promo = inPromoChannel(c.server, c.channel);
    const share = inShareChannel(c.server, c.channel);
    // The server's saved rules let members bring up their own thing here.
    const allowed = promo || !!c.server?.naming;
    const asks = SOLICIT.test(t);
    if (asks)
      return 'That line asks people into the DMs ("dm me", "dms open", "who wants to know"). Most servers ban it as DM advertising, and in betting and crypto servers it is word for word what scammers post, so it gets reported. Put the pick or the answer itself in the channel: people who want more open the profile on their own.';
    if (POINTER.test(t) && !allowed)
      return 'A line pointing at the profile only goes into a server whose saved rules allow members to bring up their own thing (discord_server: naming_ok, or its promo channel), and this one\'s record does not say so. When someone asks where more of this is, "i run a small server for it" answers them without pointing; they open the profile themselves.';
    if (codes.length && !(promo && links === 1 && ownCodes.length === 1))
      return promo && !mine.length
        ? 'No invite of the brand\'s own server is saved (the user adds it on the Setup page, or set_brand server), and no other invite is posted.'
        : 'No server invites in a server channel: nearly every server bans that outright and removes the member. The invite lives in the account\'s bio; only in a channel a server gives to members\' own servers (promo_channel) does the brand\'s own invite go, once.';
    // The channel a server gives to members' own posts (picks, clips, submissions): links belong there.
    if (hosts.length && !share && !(promo && links === 1 && own.length === 1))
      return promo
        ? `In this server's ${c.server?.promo ? `#${c.server.promo}` : 'showcase'} channel one link is fine, and only to ${c.site || "the brand's own site"}${mine.length ? ' or its own server' : ''}. Take the other link out.`
        : 'No links in a server message outside the channel a server gives to them (discord_server share_channel): links from members nobody knows are removed by the server\'s bots and count as advertising. Say it in words; someone who wants the link asks.';
    if (names && !promo) {
      if (!c.server?.naming) return `Do not name ${c.brand} here: this server's record does not say its rules allow members to name their own product (discord_server, naming_ok), and an unasked product name is advertising. Answer the question without it; "i run a small server for this so im biased" is as far as it goes.`;
      if (!DISCLOSED.test(t)) return `Naming ${c.brand} is only fine here as an answer to someone who asked, and only with it said plainly that it is yours ("i run it", "i make it"). Posing as a member or a customer of your own thing is what gets a public callout and a ban.`;
    }
    return null;
  }

  // A DM the other person started.
  if (DM_DANGER.test(t)) return 'No payment, wallets or "verify" in a DM: that is what every Discord scam looks like, and people are told to report it. If they brought it up, say that everything goes through the site and nothing happens in DMs.';
  if (links) {
    if (c.early) return 'No links in Discord DMs during the first warm-up weeks (a new account sending links in DMs is what Discord\'s spam filter is built for). Answer in words ("the invite is in my bio" is fine in a DM they started); the link can come later.';
    if (!c.repliedBefore) return 'No link in the first reply of a DM: answer what they asked, or ask one question about what they are trying to do. A link only after they ask what it is or where to get it.';
    if (links > 1) return 'One link at most in a DM.';
    if (codes.length && !ownCodes.length) return `An invite in a DM only ever goes to the brand's own server${mine.length ? ` (${mine[0]})` : ': none is saved yet (the user adds it on the Setup page, or set_brand server)'}.`;
    if (hosts.length && !own.length) return `A link in a DM only goes to ${c.site || "the brand's own site"}, never anywhere else.`;
  }
  if (names && !DISCLOSED.test(t)) return `When ${c.brand} is named in a DM, say in the same message that you make it. Never as if you were just a user of it.`;
  return null;
}

// ── The user's own group as a source of videos (Setup > Your Discord group) ─
// A channel's kind sets two starting points the user can change per channel: how long a post stays usable (a pick is
// dead once its game starts, a call within hours, a deal when its price moves) and how much of a post a video shows
// (one item, so the rest stays in the group, or all of it). The hours are recommended ones, not measured.

export const DC_KINDS: Record<DcKind, { label: string; fresh: number; free: 'one' | 'all'; format: string }> = {
  picks: { label: 'Sports picks', fresh: 12, free: 'one', format: 'group-pick' },
  calls: { label: 'Crypto or stock calls', fresh: 4, free: 'one', format: 'group-pick' },
  deals: { label: 'Deals', fresh: 12, free: 'all', format: 'group-deals' },
  other: { label: 'Something else', fresh: 48, free: 'all', format: 'group-explainer' },
};
export const DC_KIND_IDS = Object.keys(DC_KINDS) as DcKind[];

/** Hours a source's posts stay usable for a video; 0 = no limit (a source saved without a kind). */
export const sourceFresh = (s: Pick<DcSource, 'kind' | 'fresh'>): number => (s.fresh && s.fresh > 0 ? s.fresh : s.kind ? DC_KINDS[s.kind].fresh : 0);
/** How much of a post a video may show. */
export const sourceFree = (s: Pick<DcSource, 'kind' | 'free'>): 'one' | 'all' => s.free ?? (s.kind ? DC_KINDS[s.kind].free : 'all');
/** A source's terms in a few words, for the lists the AI reads. */
export function sourceTerms(s: Pick<DcSource, 'kind' | 'fresh' | 'free'>): string {
  const hours = sourceFresh(s);
  return [s.kind ? DC_KINDS[s.kind].label.toLowerCase() : '', hours ? `a post is usable for ${hours}h` : '', s.kind || s.free ? (sourceFree(s) === 'one' ? 'one item a video, the rest stays in the group' : 'a video may show all of a post') : ''].filter(Boolean).join('; ');
}
