// Web preview only (used for screenshots): a flat drawing of the same pins. The app uses Apple Maps.
import { View } from 'react-native';
import { radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { Pin, regionFor, type CityPin } from './MapPin';

export type { CityPin };

// The city with strictly more friends than every other (a lone city counts). None when the top cities tie.
function busiestCity(pins: CityPin[]): number | null {
  if (!pins.length) return null;
  const [first, second] = [...pins].sort((a, b) => b.count - a.count);
  return !second || first.count > second.count ? first.city_id : null;
}

export function FriendMap({ pins, center }: { pins: CityPin[]; center?: { lat: number; lng: number } }) {
  const { c } = useTheme();
  const r = regionFor(pins, center);
  // Only one city gets the ring, and only when it is clearly the busiest.
  const busiest = busiestCity(pins);
  return (
    <View style={{ height: 240, borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: c.line, backgroundColor: c.panel }}>
      {[20, 40, 60, 80].map((v) => (
        <View key={`h${v}`} style={{ position: 'absolute', left: 0, right: 0, top: `${v}%`, height: 1, backgroundColor: c.line, opacity: 0.5 }} />
      ))}
      {[20, 40, 60, 80].map((v) => (
        <View key={`v${v}`} style={{ position: 'absolute', top: 0, bottom: 0, left: `${v}%`, width: 1, backgroundColor: c.line, opacity: 0.5 }} />
      ))}
      {pins.map((p) => {
        const x = 50 + ((p.lng - r.longitude) / r.longitudeDelta) * 100;
        const y = 50 - ((p.lat - r.latitude) / r.latitudeDelta) * 100;
        return (
          <View key={p.city_id} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, transform: [{ translateX: -20 }, { translateY: -16 }], width: 40, alignItems: 'center' }}>
            <Pin count={p.count} busiest={p.city_id === busiest} label={p.city_name} />
          </View>
        );
      })}
    </View>
  );
}
