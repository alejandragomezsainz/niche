// A simple bottom sheet of actions (Report, Block, Delete), and the report form.
import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { rpc } from '@/lib/supabase';
import { errorMessage } from '@/lib/errors';
import { notice } from '@/lib/confirm';
import { Body, Button, Eyebrow, Field, Title } from './ui';

export type SheetAction = { label: string; onPress: () => void; destructive?: boolean };

export function ActionSheet({ visible, onClose, actions, title }: { visible: boolean; onClose: () => void; actions: SheetAction[]; title?: string }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(4,6,15,0.4)', justifyContent: 'flex-end' }} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={{ backgroundColor: c.panel, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card,
          paddingHorizontal: 20, paddingTop: 16, paddingBottom: insets.bottom + 16, gap: 4 }}>
          {title ? <Eyebrow style={{ marginBottom: 6 }}>{title}</Eyebrow> : null}
          {actions.map((a) => (
            <Pressable key={a.label} onPress={() => { onClose(); setTimeout(a.onPress, 250); }} accessibilityRole="button"
              style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.hair }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: a.destructive ? c.danger : c.text }}>{a.label}</Text>
            </Pressable>
          ))}
          <Pressable onPress={onClose} style={{ paddingVertical: 14 }} accessibilityRole="button">
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.muted }}>Cancel</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const REASONS = [
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'hate', label: 'Hate speech' },
  { value: 'sexual', label: 'Sexual content' },
  { value: 'violence', label: 'Violence or threats' },
  { value: 'impersonation', label: 'Pretending to be someone else' },
  { value: 'underage', label: 'Someone under 16' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Something else' },
];

export type ReportTarget = { type: 'post' | 'comment' | 'midnight_post' | 'member'; id: string };

export function ReportSheet({ target, onClose }: { target: ReportTarget | null; onClose: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  async function send() {
    if (!target || !reason) return;
    try {
      await rpc('report_content', { p_target_type: target.type, p_target_id: target.id, p_reason: reason, p_details: details || null });
      onClose();
      setReason(null);
      setDetails('');
      notice('Thank you', 'The founder reviews every report within 24 hours. You can also block this member.');
    } catch (e) {
      notice('Could not send', errorMessage(e));
    }
  }
  return (
    <Modal visible={!!target} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(4,6,15,0.4)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: c.bg, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card,
          padding: 20, paddingBottom: insets.bottom + 20, gap: 12 }}>
          <Title size={26}>Report</Title>
          <Body muted small>Reports are private. The person is not told who reported them.</Body>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {REASONS.map((r) => (
              <Pressable key={r.value} onPress={() => setReason(r.value)} accessibilityRole="radio" accessibilityState={{ selected: reason === r.value }}
                style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1,
                  borderColor: reason === r.value ? c.fill : c.line2, backgroundColor: reason === r.value ? c.fill : c.panel }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: reason === r.value ? c.onfill : c.text }}>{r.label}</Text>
              </Pressable>
            ))}
          </View>
          <Field placeholder="Anything to add (optional)" value={details} onChangeText={setDetails} multiline maxLength={1000} />
          <Button label="Send report" onPress={send} disabled={!reason} />
          <Button kind="link" label="Cancel" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
