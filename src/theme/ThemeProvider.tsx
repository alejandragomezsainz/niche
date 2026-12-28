import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { defaultVoteColour, palettes, voteColours, type Palette, type ThemeName, type VoteColour } from './tokens';

const STORAGE_KEY = 'niche.theme';
const VOTE_KEY = 'niche.voteColour';

type ThemeContextValue = {
  name: ThemeName; c: Palette; setName: (name: ThemeName) => void;
  /** The member's own vote colour choice, or null to follow the theme. */
  voteChoice: VoteColour | null; setVoteChoice: (v: VoteColour | null) => void;
  vote: (typeof voteColours)[VoteColour];
};

const ThemeContext = createContext<ThemeContextValue>({
  name: 'navy', c: palettes.navy, setName: () => {}, voteChoice: null, setVoteChoice: () => {}, vote: voteColours.burgundy,
});

function read(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, value);
  } catch {
    // not fatal
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [name, setNameState] = useState<ThemeName>(() => (read(STORAGE_KEY) === 'cream' ? 'cream' : 'navy'));
  const [voteChoice, setVoteState] = useState<VoteColour | null>(() => {
    const v = read(VOTE_KEY);
    return v === 'pink' || v === 'burgundy' ? v : null;
  });
  const value = useMemo<ThemeContextValue>(() => ({
    name,
    c: palettes[name],
    setName: (next) => { setNameState(next); write(STORAGE_KEY, next); },
    voteChoice,
    setVoteChoice: (v) => { setVoteState(v); write(VOTE_KEY, v); },
    vote: voteColours[voteChoice ?? defaultVoteColour(name)],
  }), [name, voteChoice]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** After Midnight in Navy is one step darker. */
export function MidnightTheme({ children }: { children: ReactNode }) {
  const t = useContext(ThemeContext);
  const value = useMemo(() => (t.name === 'navy' ? { ...t, c: palettes.navyMidnight } : t), [t]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
