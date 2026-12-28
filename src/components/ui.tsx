// The building blocks every screen uses, styled from the final visual design:
// Bodoni Moda titles (second word italic), DM Sans text, small uppercase labels,
// fully rounded pills, 22px cards, no shadows, no stickers, no emoji.
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { supabase } from '@/lib/supabase';
import { Icon } from './Icon';
import { LogoMark } from './Marks';

function useUnread() {
  const q = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: async () => {
      const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
      return count ?? 0;
    },
  });
  return q.data ?? 0;
}

export function Screen({ children, scroll = true, padded = true, footer, refreshControl }: {
  children: ReactNode; scroll?: boolean; padded?: boolean; footer?: ReactNode; refreshControl?: React.ReactElement<any>;
}) {
  const { c } = useTheme();
  const inner = <View style={[padded && styles.padded, { gap: 14 }]}>{children}</View>;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 120 }} refreshControl={refreshControl}>
          {inner}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{inner}</View>
      )}
      {footer ? <View style={[styles.padded, { paddingBottom: 16, paddingTop: 8 }]}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Eyebrow({ children, style, muted }: { children: ReactNode; style?: StyleProp<TextStyle>; muted?: boolean }) {
  const { c } = useTheme();
  return <Text style={[styles.eyebrow, { color: muted ? c.muted : c.accent }, style]}>{children}</Text>;
}

/** Screen titles: Bodoni Moda 32px; the optional second word is set in italic ("The *Map*"). */
export function Title({ children, italic, size = 32, style, numberOfLines }: {
  children: ReactNode; italic?: string; size?: number; style?: StyleProp<TextStyle>; numberOfLines?: number;
}) {
  const { c } = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: fonts.display, fontSize: size, color: c.text, lineHeight: size * 1.15 }, style]}>
      {children}
      {italic ? <Text style={{ fontFamily: fonts.displayItalic }}>{` ${italic}`}</Text> : null}
    </Text>
  );
}

/** Points and percentages: Bodoni Moda italic in the highlight colour. */
export function Figure({ children, size = 20, style }: { children: ReactNode; size?: number; style?: StyleProp<TextStyle> }) {
  const { c } = useTheme();
  return <Text style={[{ fontFamily: fonts.displayItalic, fontSize: size, color: c.accent }, style]}>{children}</Text>;
}

export function Body({ children, muted, small, style, numberOfLines }: {
  children: ReactNode; muted?: boolean; small?: boolean; style?: StyleProp<TextStyle>; numberOfLines?: number;
}) {
  const { c } = useTheme();
  return (
    <Text numberOfLines={numberOfLines}
      style={[{ fontFamily: fonts.body, fontSize: small ? 12 : 14, lineHeight: small ? 17 : 20, color: muted ? c.muted : c.text }, style]}>
      {children}
    </Text>
  );
}

export function Strong({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { c } = useTheme();
  return <Text style={[{ fontFamily: fonts.semibold, fontSize: 14, color: c.text }, style]}>{children}</Text>;
}

export function Header({ eyebrow, title, italic, right, back }: {
  eyebrow?: string; title: string; italic?: string; right?: ReactNode; back?: string;
}) {
  return (
    <View style={{ gap: 6, marginTop: 8 }}>
      {back ? <BackLink label={back} /> : null}
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Title italic={italic} style={{ flexShrink: 1 }}>{title}</Title>
        {right}
      </View>
    </View>
  );
}

/** The header of the five tabs: logo mark, title, then the bell on the right.
 *  (The envelope arrives with chat in V2.) */
export function AppHeader({ title, italic, eyebrow }: { title: string; italic?: string; eyebrow?: ReactNode }) {
  const { c } = useTheme();
  const unread = useUnread();
  return (
    <View style={{ gap: 10, marginTop: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <LogoMark size={28} />
        <Title italic={italic} style={{ flex: 1 }} numberOfLines={1}>{title}</Title>
        <Pressable onPress={() => router.push('/notifications')} hitSlop={10} accessibilityRole="button"
          accessibilityLabel={unread ? `Notifications, ${unread} new` : 'Notifications'}>
          <Icon name="bell" size={21} color={c.text} />
          {unread ? <View style={{ position: 'absolute', top: -1, right: -1, width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent }} /> : null}
        </Pressable>
      </View>
      {eyebrow}
    </View>
  );
}

export function BackLink({ label, onPress }: { label: string; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="link" hitSlop={10}
      onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: c.muted }}>{label}</Text>
    </Pressable>
  );
}

type ButtonKind = 'primary' | 'outline' | 'small' | 'smallFilled' | 'link';

export function Button({ label, onPress, kind = 'primary', disabled, busy, style, accessibilityLabel }: {
  label: string; onPress?: () => void | Promise<void>; kind?: ButtonKind; disabled?: boolean; busy?: boolean;
  style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const [running, setRunning] = useState(false);
  const isBusy = busy || running;
  const press = async () => {
    if (!onPress || disabled || isBusy) return;
    const r = onPress();
    if (r && typeof (r as Promise<void>).then === 'function') {
      setRunning(true);
      try {
        await r;
      } finally {
        setRunning(false);
      }
    }
  };
  if (kind === 'link') {
    return (
      <Pressable onPress={press} disabled={disabled} hitSlop={8} accessibilityRole="button" style={[{ alignSelf: 'center', padding: 6 }, style]}>
        <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.accent, opacity: disabled ? 0.5 : 1 }}>{label}</Text>
      </Pressable>
    );
  }
  const small = kind === 'small' || kind === 'smallFilled';
  const filled = kind === 'primary' || kind === 'smallFilled';
  return (
    <Pressable onPress={press} disabled={disabled || isBusy} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, busy: isBusy }}
      style={({ pressed }) => [
        {
          borderRadius: radius.pill,
          backgroundColor: filled ? c.fill : 'transparent',
          borderWidth: filled ? 0 : 1,
          borderColor: filled ? c.fill : c.line2,
          paddingVertical: small ? 7 : 16,
          paddingHorizontal: small ? 14 : 24,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
          alignSelf: small ? 'flex-start' : 'stretch',
        },
        style,
      ]}>
      {isBusy ? (
        <ActivityIndicator color={filled ? c.onfill : c.text} size="small" />
      ) : (
        <Text style={{
          fontFamily: small ? fonts.medium : fonts.semibold, fontSize: small ? 12 : 13, letterSpacing: small ? 0.2 : 0.6,
          color: filled ? c.onfill : c.text,
        }}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label?: string; hint?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Eyebrow>{label}</Eyebrow> : null}
      <TextInput placeholderTextColor={c.ph} {...props}
        style={[{
          backgroundColor: c.panel, borderColor: c.line, borderWidth: 1, borderRadius: radius.input,
          paddingHorizontal: 14, paddingVertical: 12, fontFamily: fonts.body, fontSize: 14, color: c.text,
        }, props.style]} />
      {hint ? <Body small muted>{hint}</Body> : null}
    </View>
  );
}

export function Card({ children, style, outlined }: { children: ReactNode; style?: StyleProp<ViewStyle>; outlined?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[{
      backgroundColor: c.panel, borderRadius: radius.card, borderWidth: 1, borderColor: outlined ? c.accent : c.line,
      padding: 16, gap: 10,
    }, style]}>{children}</View>
  );
}

export function Row({ children, onPress, style, last }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; last?: boolean }) {
  const { c } = useTheme();
  const content = (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11,
      borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: c.hair }, style]}>{children}</View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button">{content}</Pressable> : content;
}

export function Segmented<T extends string>({ options, value, onChange, style }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', gap: 8 }, style]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={{ flex: 1, borderRadius: radius.pill, paddingVertical: 10, alignItems: 'center',
              backgroundColor: on ? c.fill : 'transparent', borderWidth: 1, borderColor: on ? c.fill : c.line2 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: on ? c.onfill : c.text }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }}
      style={{ borderRadius: radius.pill, paddingVertical: 8, paddingHorizontal: 16, borderWidth: 1,
        borderColor: on ? c.fill : c.line2, backgroundColor: on ? c.fill : 'transparent' }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: on ? c.onfill : c.text }}>{label}</Text>
    </Pressable>
  );
}

/** A row of pills where one is active (Posts · Niche Wish, Most visited · Lift a fork · In town...). */
export function PillRow<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityRole="tablist">
      {options.map((o) => <Chip key={o.value} label={o.label} on={o.value === value} onPress={() => onChange(o.value)} />)}
    </ScrollView>
  );
}

/** Thin progress bar (membership card, level banner). */
export function Progress({ value, color, track }: { value: number; color?: string; track?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ height: 2, borderRadius: 1, backgroundColor: track ?? c.line, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height: 2, backgroundColor: color ?? c.accent }} />
    </View>
  );
}

export function SwitchRow({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.panel,
        borderWidth: 1, borderColor: c.line, borderRadius: radius.card, paddingHorizontal: 16, paddingVertical: 13, gap: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Body>{label}</Body>
        {hint ? <Body small muted>{hint}</Body> : null}
      </View>
      <View style={{ width: 42, height: 24, borderRadius: 12, padding: 2, backgroundColor: value ? c.fill : 'transparent',
        borderWidth: 1, borderColor: value ? c.fill : c.line2, justifyContent: 'center' }}>
        <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: value ? c.onfill : c.muted, alignSelf: value ? 'flex-end' : 'flex-start' }} />
      </View>
    </Pressable>
  );
}

export function initials(first?: string | null, last?: string | null) {
  return `${(first ?? '').trim().charAt(0)}${(last ?? '').trim().charAt(0)}`.toUpperCase() || '·';
}

export function Avatar({ uri, first, last, size = 36 }: { uri?: string | null; first?: string | null; last?: string | null; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: c.line2,
      backgroundColor: c.panel, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" accessibilityIgnoresInvertColors />
      ) : (
        <Text style={{ fontFamily: fonts.display, fontSize: size * 0.38, color: c.text }}>{initials(first, last)}</Text>
      )}
    </View>
  );
}

export function Placeholder({ index = 0, label, style, children }: { index?: number; label?: string; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={[{ backgroundColor: c.tints[Math.abs(index) % c.tints.length], justifyContent: 'flex-end', padding: 8 }, style]}>
      {children}
      {label ? <Text style={{ fontFamily: fonts.medium, fontSize: 10, color: c.muted }}>{label}</Text> : null}
    </View>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ paddingVertical: 24, alignItems: 'center' }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: c.muted, textAlign: 'center' }}>{children}</Text>
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  if (!children) return null;
  return <Text accessibilityRole="alert" style={{ fontFamily: fonts.medium, fontSize: 13, color: c.danger }}>{children}</Text>;
}

export function Loading() {
  const { c } = useTheme();
  return (
    <View style={{ paddingVertical: 32, alignItems: 'center' }}>
      <ActivityIndicator color={c.muted} />
    </View>
  );
}

export function Divider() {
  const { c } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.hair }} />;
}

const styles = StyleSheet.create({
  padded: { paddingHorizontal: 20 },
  eyebrow: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
});
