// A city pin: a circle in the text colour with the friend count inside; the busiest city has an extra ring.
import { Text, View } from 'react-native';
import { fonts } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export type CityPin = { city_id: number; city_name: string; lat: number; lng: number; count: number };

export function Pin({ count, busiest, label }: { count: number; busiest?: boolean; label?: string }) {
  const { c } = useTheme();
  const dot = (
    <View style={{ minWidth: 26, height: 26, borderRadius: 13, backgroundColor: c.text, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: c.bg }}>{count}</Text>
    </View>
  );
  return (
    <View style={{ alignItems: 'center', gap: 3 }}>
      {busiest ? <View style={{ padding: 3, borderRadius: 18, borderWidth: 1, borderColor: c.text }}>{dot}</View> : dot}
      {label ? <Text style={{ fontFamily: fonts.medium, fontSize: 10, color: c.text }}>{label}</Text> : null}
    </View>
  );
}

/** A region that shows every pin (or the member's own city when there are none). */
export function regionFor(pins: CityPin[], center?: { lat: number; lng: number }) {
  if (!pins.length) return { latitude: center?.lat ?? 46.5, longitude: center?.lng ?? 4, latitudeDelta: 14, longitudeDelta: 14 };
  const lats = pins.map((p) => p.lat), lngs = pins.map((p) => p.lng);
  const [a, b, x, y] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  return { latitude: (a + b) / 2, longitude: (x + y) / 2, latitudeDelta: Math.max(4, (b - a) * 1.6), longitudeDelta: Math.max(4, (y - x) * 1.6) };
}
