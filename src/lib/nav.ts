import { BarChart3, Bot, Boxes, Clapperboard, Gauge, GraduationCap, Layers, LayoutGrid, LifeBuoy, LineChart, Palette, Smile, TrendingUp, Users } from 'lucide-react';
import type { PageId } from '@shared/types';

// The sidebar's menus: the full one (every page) and the simple one (the default since 2026-12-11, after a user said
// the sidebar was cluttered): the everyday pages, with everything else on the More page.

export type GroupId = 'home' | 'styles' | 'create' | 'grow' | 'train' | 'ai' | 'krypt' | 'multi' | 'kip' | 'resources' | 'accounts' | 'results' | 'more';

export interface NavGroup {
  id: GroupId;
  label: string;
  icon: typeof BarChart3;
  pages: Array<{ id: PageId; label: string }>;
  /** The page the group opens on the first time (default: the first one listed). */
  first?: PageId;
}

/** Five places instead of thirteen pages: the open group lists its pages underneath. Setup is the gear at the bottom. */
export const GROUPS: NavGroup[] = [
  { id: 'home', label: 'Home', icon: Gauge, pages: [{ id: 'dashboard', label: 'Home' }] },
  { id: 'styles', label: 'Styles', icon: Palette, pages: [{ id: 'styles', label: 'Styles' }] },
  { id: 'create', label: 'Create', icon: Clapperboard, first: 'studio', pages: [{ id: 'next-run', label: 'Next run' }, { id: 'studio', label: 'Studio' }, { id: 'sets', label: '3D sets' }, { id: 'town', label: 'Town studio' }, { id: 'long', label: 'Long videos' }, { id: 'thumbnails', label: 'Thumbnails' }, { id: 'examples', label: 'Examples' }, { id: 'library', label: 'Library' }, { id: 'campaigns', label: 'Campaigns' }, { id: 'voices', label: 'Voices' }] },
  { id: 'grow', label: 'Grow', icon: TrendingUp, pages: [{ id: 'accounts', label: 'Accounts' }, { id: 'keyword-dms', label: 'Keyword DMs' }, { id: 'warming', label: 'Warm-up' }, { id: 'results', label: 'Results' }, { id: 'changes', label: 'What Marketo changed' }, { id: 'research', label: 'Research' }] },
  { id: 'train', label: 'Training', icon: GraduationCap, pages: [{ id: 'train-rank', label: 'Rank' }, { id: 'train-hooks', label: 'Hooks' }, { id: 'train-topics', label: 'Topics' }, { id: 'train-notes', label: 'Notes' }] },
  { id: 'ai', label: 'AI', icon: Bot, pages: [{ id: 'autopilot', label: 'Autopilot' }, { id: 'agents', label: 'Connect' }, { id: 'chat', label: 'Chat' }, { id: 'usage', label: 'Usage' }] },
  { id: 'krypt', label: 'Krypt tools', icon: Boxes, pages: [{ id: 'krypt', label: 'Krypt tools' }, { id: 'network', label: 'Krypt Network' }] },
  { id: 'multi', label: 'Multi run', icon: Layers, pages: [{ id: 'multi-run', label: 'Multi run' }] },
  { id: 'kip', label: 'Kip', icon: Smile, pages: [{ id: 'kip', label: 'Kip' }] },
  { id: 'resources', label: 'Resources', icon: LifeBuoy, pages: [{ id: 'resources', label: 'Resources' }] },
  // The full menu reaches More too (the llms.txt guide, the menu switch, Krypt Network and changes cards).
  { id: 'more', label: 'More', icon: LayoutGrid, pages: [{ id: 'more', label: 'More' }] },
];
/** The simple menu (the default): the pages most people use every day; everything else is one click away under More. */
export const SIMPLE_GROUPS: NavGroup[] = [
  { id: 'home', label: 'Home', icon: Gauge, pages: [{ id: 'dashboard', label: 'Home' }] },
  // Styles back in the simple menu (user, 2026-12-12: "styles should be back on left nav bar").
  { id: 'styles', label: 'Styles', icon: Palette, pages: [{ id: 'styles', label: 'Styles' }] },
  { id: 'create', label: 'Create', icon: Clapperboard, first: 'studio', pages: [{ id: 'studio', label: 'Studio' }, { id: 'next-run', label: 'Next run' }, { id: 'library', label: 'Library' }] },
  { id: 'accounts', label: 'Accounts', icon: Users, pages: [{ id: 'accounts', label: 'Accounts' }] },
  { id: 'results', label: 'Results', icon: LineChart, pages: [{ id: 'results', label: 'Results' }] },
  { id: 'kip', label: 'Kip', icon: Smile, pages: [{ id: 'kip', label: 'Kip' }] },
  { id: 'more', label: 'More', icon: LayoutGrid, pages: [{ id: 'more', label: 'More' }] },
];
export const groupOf = (p: PageId, groups: NavGroup[] = GROUPS): GroupId | null => groups.find((g) => g.pages.some((x) => x.id === p))?.id ?? (groups === GROUPS ? null : 'more');
