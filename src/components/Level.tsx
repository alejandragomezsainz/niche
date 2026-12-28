// The membership card (design update, section 6): its colour changes as the member moves up.
// Layout is the same on every card: level label, keyhole mark, the number in large Bodoni italic,
// then city and points, with a thin bar to the next level.
import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { cfg, levelName } from '@/lib/config';
import { pad4 } from '@/lib/format';
import { LogoMark } from './Marks';
import { Progress } from './ui';

type Tier = 'guest' | 'member' | 'insider' | 'director' | 'founder';

export function tierFor(level: number, role?: string | null): Tier {
  if (role === 'founder') return 'founder';
  if (role === 'director') return 'director';
  return level >= 3 ? 'insider' : level === 2 ? 'member' : 'guest';
}

const TIERS: Record<Exclude<Tier, 'guest'>, { bg: string; text: string; mark: string; border: string | null }> = {
  member: { bg: '#1B2A52', text: '#F4EEE0', mark: '#F4EEE0', border: '#34457A' },
  insider: { bg: '#5A1420', text: '#F6EADF', mark: '#E3D2A4', border: null },
  director: { bg: '#08080A', text: '#F4EEE0', mark: '#E3D2A4', border: '#E3D2A4' },
  founder: { bg: '#C6CAD1', text: '#14161A', mark: '#14161A', border: '#D5D8DD' },
};

export function MembershipCard({ level, role, founding, number, kind, city, points }: {
  level: number; role?: string | null; founding: boolean; number: number | null; kind?: string | null;
  city?: string | null; points: number;
}) {
  const { c } = useTheme();
  const tier = tierFor(level, role);
  const t = tier === 'guest' ? { bg: '#F1E6CC', text: '#0F1C3F', mark: '#0F1C3F', border: c.text } : TIERS[tier];
  const name = tier === 'founder' ? 'Founder' : tier === 'director' ? 'Director' : levelName(level);
  const label = tier === 'founder' ? 'Founder' : founding ? `Founding member · ${name}` : name;
  const ranked = tier === 'founder' || tier === 'director';
  const next = ranked ? null : level === 1 ? cfg.LEVELS.MEMBER_THRESHOLD : level === 2 ? cfg.LEVELS.INSIDER_THRESHOLD : null;
  const numberText = number ? `No. ${pad4(number)}` : kind === 'review' ? 'Review account' : kind === 'test' ? 'Test account' : 'No. ----';

  const content = (
    <View style={{ padding: 20, gap: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', color: t.text }}>{label}</Text>
        <LogoMark size={26} color={t.mark} />
      </View>
      <Text style={{ fontFamily: fonts.displayItalic, fontSize: 40, lineHeight: 46, color: t.mark }}>{numberText}</Text>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: t.text }}>{city ?? ''}</Text>
          <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: t.text }}>
            {next ? `${points} / ${next} points` : `${points} points`}
          </Text>
        </View>
        {next ? <Progress value={points / next} color={t.mark} track={`${t.text}33`} /> : null}
      </View>
    </View>
  );

  const frame = { borderRadius: radius.card, overflow: 'hidden' as const, borderWidth: t.border ? 1 : 0, borderColor: t.border ?? 'transparent' };
  if (tier === 'founder') {
    return (
      <LinearGradient colors={['#F4F5F7', '#C6CAD1', '#ECEEF1', '#A9AEB6']} locations={[0, 0.42, 0.58, 1]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={frame}>
        {content}
      </LinearGradient>
    );
  }
  return <View style={[frame, { backgroundColor: t.bg }]}>{content}</View>;
}

export function LevelBadge({ level, role }: { level: number; role?: string | null }) {
  const { c } = useTheme();
  const tier = tierFor(level, role);
  const name = tier === 'founder' ? 'Founder' : tier === 'director' ? 'Director' : levelName(level);
  return (
    <View style={{ borderWidth: 1, borderColor: c.accent, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 10, letterSpacing: 1.4, color: c.accent, textTransform: 'uppercase' }}>{name}</Text>
    </View>
  );
}
