// Colours, lettering and shapes from the final visual design (design update, sections 1-3).
// Two themes: Navy (dark, the default) and Cream (light). After Midnight in Navy is one step darker.
export type ThemeName = 'cream' | 'navy';
export type VoteColour = 'pink' | 'burgundy';

export type Palette = {
  bg: string; panel: string; well: string; line: string; line2: string; hair: string;
  text: string; muted: string; ph: string;
  /** Highlight: italic accents, small labels, points. */
  accent: string;
  /** Primary button and active tab. */
  fill: string; onfill: string;
  /** Photo placeholder tones. */
  tints: string[];
  danger: string;
  dark: boolean;
};

const navy: Palette = {
  bg: '#0B1630', panel: '#121F40', well: '#0F1A38', line: '#27345A', line2: '#34457A', hair: '#27345A',
  text: '#F4EEE0', muted: '#AEB6C8', ph: '#7F88A0', accent: '#E3D2A4', fill: '#F4EEE0', onfill: '#0B1630',
  tints: ['#1B2A52', '#243565'], danger: '#F2A7A7', dark: true,
};

export const palettes: Record<ThemeName | 'navyMidnight', Palette> = {
  navy,
  navyMidnight: { ...navy, bg: '#060C1E', panel: '#0E1936', well: '#0A1430', line: '#22305A', hair: '#22305A', tints: ['#16244A', '#1E2F5E'] },
  cream: {
    bg: '#F1E6CC', panel: '#F8F0DC', well: '#EDE0C2', line: '#D9CBA6', line2: '#C9B98F', hair: '#D9CBA6',
    text: '#0F1C3F', muted: '#5A5F74', ph: '#8A8C98', accent: '#2A3A6E', fill: '#0F1C3F', onfill: '#F1E6CC',
    tints: ['#E2D4B0', '#D6C69C'], danger: '#8A1C2B', dark: false,
  },
};

/** The only bright colour in the app: Niche Wish's banner and header. */
export const voteColours: Record<VoteColour, { bg: string; text: string; chipBg: string; chipText: string }> = {
  pink: { bg: '#FF2A8A', text: '#2B0A18', chipBg: '#2B0A18', chipText: '#FFE3F0' },
  burgundy: { bg: '#6E1A2B', text: '#F6EADF', chipBg: '#F6EADF', chipText: '#4A0F1B' },
};
export const defaultVoteColour = (theme: ThemeName): VoteColour => (theme === 'cream' ? 'pink' : 'burgundy');

export const fonts = {
  /** Bodoni Moda: wordmark, screen titles, names of places, big numbers. */
  display: 'BodoniModa_500Medium',
  displayItalic: 'BodoniModa_500Medium_Italic',
  displayLight: 'BodoniModa_400Regular',
  displayLightItalic: 'BodoniModa_400Regular_Italic',
  displayBold: 'BodoniModa_600SemiBold',
  /** Cormorant Garamond italic 600: only the headline inside the vote banner and header. */
  vote: 'CormorantGaramond_600SemiBold_Italic',
  /** DM Sans: everything else. */
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semibold: 'DMSans_700Bold',
};

export const radius = { input: 16, card: 22, tile: 18, pill: 999, tabbar: 28 };
