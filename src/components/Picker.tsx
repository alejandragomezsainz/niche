// A select box that opens a searchable list (schools, universities, cities, places).
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { BackLink, Body, Eyebrow, Field, Row, Title } from './ui';

export type Option<T> = { value: T; label: string; sub?: string };

export const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function Picker<T>({ label, placeholder, options, value, onChange, onSearch, allowNone, noneLabel = 'None' }: {
  label?: string; placeholder: string; options: Option<T>[]; value: T | null; onChange: (v: T | null, o?: Option<T>) => void;
  onSearch?: (q: string) => void; allowNone?: boolean; noneLabel?: string;
}) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const selected = options.find((o) => o.value === value);
  const shown = useMemo(() => {
    if (onSearch) return options;
    const n = normalize(q);
    return n ? options.filter((o) => normalize(o.label).includes(n) || normalize(o.sub ?? '').includes(n)) : options;
  }, [options, q, onSearch]);

  return (
    <View style={{ gap: 6 }}>
      {label ? <Eyebrow>{label}</Eyebrow> : null}
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={label ?? placeholder}
        style={{ backgroundColor: c.panel, borderColor: c.line2, borderWidth: 1, borderRadius: radius.input,
          paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: fonts.body, fontSize: 14, color: selected ? c.text : c.ph, flex: 1 }} numberOfLines={1}>
          {selected?.label ?? placeholder}
        </Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 12, color: c.muted }}>Choose</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
          <View style={{ paddingHorizontal: 20, gap: 12, paddingTop: 12 }}>
            <BackLink label="Close" onPress={() => setOpen(false)} />
            <Title size={28}>{label ?? placeholder}</Title>
            <Field placeholder="Search" value={q} autoFocus autoCorrect={false}
              onChangeText={(t) => { setQ(t); onSearch?.(t); }} />
          </View>
          <FlatList
            style={{ paddingHorizontal: 20 }}
            keyboardShouldPersistTaps="handled"
            data={shown}
            keyExtractor={(o, i) => `${String(o.value)}-${i}`}
            ListHeaderComponent={allowNone ? (
              <Row onPress={() => { onChange(null); setOpen(false); }}><Body muted>{noneLabel}</Body></Row>
            ) : undefined}
            ListEmptyComponent={<Body muted style={{ paddingVertical: 16 }}>{onSearch && q.length < 2 ? 'Type to search' : 'No matches'}</Body>}
            renderItem={({ item }) => (
              <Row onPress={() => { onChange(item.value, item); setOpen(false); setQ(''); }}>
                <View style={{ flex: 1 }}>
                  <Body style={{ fontFamily: item.value === value ? fonts.semibold : fonts.body }}>{item.label}</Body>
                  {item.sub ? <Body small muted>{item.sub}</Body> : null}
                </View>
              </Row>
            )}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}
