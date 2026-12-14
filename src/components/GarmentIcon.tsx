import {
  IconBallFootball,
  IconCategory,
  IconHandStop,
  IconHanger,
  IconHanger2,
  IconJacket,
  IconMoon,
  IconShirt,
  IconShirtSport,
  IconSnowflake,
  IconSock,
  IconSunglasses,
  IconTie,
  IconWash,
  type Icon,
} from '@tabler/icons-react';
import type { IconName } from '../lib/catalog';

/** Only the icons used by the catalog are imported, so the bundle stays small. */
const ICONS: Record<IconName, Icon> = {
  shirt: IconShirt,
  'shirt-sport': IconShirtSport,
  tie: IconTie,
  hanger: IconHanger,
  'hanger-2': IconHanger2,
  'ball-football': IconBallFootball,
  moon: IconMoon,
  jacket: IconJacket,
  snowflake: IconSnowflake,
  'hand-stop': IconHandStop,
  sock: IconSock,
  wash: IconWash,
  sunglasses: IconSunglasses,
  category: IconCategory,
};

/** Outline icon of a garment type (decorative: the type name is always written next to it). */
export function GarmentIcon({ name, size = 24 }: { name: IconName; size?: number }) {
  const Cmp = ICONS[name] ?? IconCategory;
  return <Cmp size={size} stroke={1.75} aria-hidden="true" className="shrink-0" />;
}
