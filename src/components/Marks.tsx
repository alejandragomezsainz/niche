// The keyhole-in-arch logo mark and the thin-line martini glass (the app's only illustration).
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

export function LogoMark({ size = 26, color }: { size?: number; color?: string }) {
  const { c } = useTheme();
  const col = color ?? c.text;
  return (
    <Svg width={size * 0.78} height={size} viewBox="0 0 28 36" accessibilityLabel="Niché">
      <Path d="M2 35 V14 A12 12 0 0 1 26 14 V35 Z" fill="none" stroke={col} strokeWidth={1.6} strokeLinejoin="round" />
      <Circle cx={14} cy={17} r={3.6} fill={col} />
      <Path d="M12.2 19.5 L10.8 28 H17.2 L15.8 19.5 Z" fill={col} />
    </Svg>
  );
}

export function Martini({ size = 44, color }: { size?: number; color?: string }) {
  const { c } = useTheme();
  const col = color ?? c.accent;
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M6 8 H38 L22 25 Z" fill="none" stroke={col} strokeWidth={1.2} strokeLinejoin="round" />
      <Line x1={22} y1={25} x2={22} y2={38} stroke={col} strokeWidth={1.2} />
      <Line x1={15} y1={38} x2={29} y2={38} stroke={col} strokeWidth={1.2} strokeLinecap="round" />
      <Line x1={28} y1={4} x2={24} y2={16} stroke={col} strokeWidth={1.2} strokeLinecap="round" />
      <Circle cx={23.4} cy={17.2} r={1.8} fill="none" stroke={col} strokeWidth={1.2} />
    </Svg>
  );
}
