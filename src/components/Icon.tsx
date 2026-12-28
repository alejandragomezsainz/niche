// Thin line icons (SF Symbols on iPhone, Material Symbols elsewhere).
import { SymbolView } from 'expo-symbols';
import { Text } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

const names = {
  bell: { ios: 'bell', android: 'notifications', web: 'notifications', text: '◦' },
  heart: { ios: 'heart', android: 'favorite', web: 'favorite', text: '♡' },
  heartFill: { ios: 'heart.fill', android: 'favorite', web: 'favorite', text: '♥' },
  comment: { ios: 'bubble.left', android: 'chat_bubble', web: 'chat_bubble', text: '▢' },
  more: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz', text: '···' },
  play: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow', text: '▶' },
  moon: { ios: 'moon', android: 'dark_mode', web: 'dark_mode', text: '◐' },
  grid: { ios: 'square.grid.2x2', android: 'grid_view', web: 'grid_view', text: '▦' },
  single: { ios: 'rectangle', android: 'crop_portrait', web: 'crop_portrait', text: '▯' },
  envelope: { ios: 'envelope', android: 'mail', web: 'mail', text: '✉' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share', text: '↑' },
} as const;

export type IconName = keyof typeof names;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const { c } = useTheme();
  const n = names[name];
  return (
    <SymbolView
      name={{ ios: n.ios, android: n.android, web: n.web } as any}
      size={size}
      tintColor={color ?? c.text}
      weight="light"
      fallback={<Text style={{ fontSize: size * 0.8, color: color ?? c.text }}>{n.text}</Text>}
    />
  );
}
