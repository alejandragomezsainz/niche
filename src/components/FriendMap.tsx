// The map: one pin per city where friends who share their location are (city level only).
// Apple Maps on iPhone, in the muted style.
import MapView, { Marker } from 'react-native-maps';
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
  // Only one city gets the ring, and only when it is clearly the busiest.
  const busiest = busiestCity(pins);
  return (
    <View style={{ height: 240, borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
      <MapView
        style={{ flex: 1 }}
        mapType="mutedStandard"
        userInterfaceStyle={c.dark ? 'dark' : 'light'}
        showsPointsOfInterests={false}
        showsUserLocation={false}
        pitchEnabled={false}
        rotateEnabled={false}
        initialRegion={regionFor(pins, center)}
      >
        {pins.map((p) => (
          <Marker key={p.city_id} coordinate={{ latitude: p.lat, longitude: p.lng }} title={p.city_name}
            description={`${p.count} ${p.count === 1 ? 'friend' : 'friends'}`}>
            <Pin count={p.count} busiest={p.city_id === busiest} label={p.city_name} />
          </Marker>
        ))}
      </MapView>
    </View>
  );
}
