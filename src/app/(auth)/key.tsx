// "I was sent a Key": skips the request; the holder still gives their name, age and school.
import { useMemo, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Body, Button, ErrorText, Eyebrow, Field, Header, Screen } from '@/components/ui';
import { Picker } from '@/components/Picker';
import { useInstitutions } from '@/lib/reference';
import { cfg } from '@/lib/config';
import { isOldEnough, parseDob } from '@/lib/age';
import { setDraft, type KeyDraft } from '@/lib/draft';
import { useSession } from '@/lib/session';
import { errorCode, RELOAD_AFTER, submitDraft, useShowPending } from '@/lib/joining';
import { errorMessage } from '@/lib/errors';
import { AppError } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';

export default function KeyEntry() {
  const { session, me, stage, refresh } = useSession();
  const { c } = useTheme();
  const showPending = useShowPending();
  // Set by the code screen when the Key was refused after the email was confirmed.
  // It is cleared on the next try, so a later refusal still shows.
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const { data: institutions = [] } = useInstitutions();
  const [code, setCode] = useState('');
  const [first, setFirst] = useState(me?.first_name ?? '');
  const [last, setLast] = useState(me?.last_name ?? '');
  const [dob, setDob] = useState('');
  const [school, setSchool] = useState<number | null>(null);
  const [sFrom, setSFrom] = useState('');
  const [sTo, setSTo] = useState('');
  const [university, setUniversity] = useState<number | null>(null);
  const [uFrom, setUFrom] = useState('');
  const [uTo, setUTo] = useState('');
  const [error, setError] = useState('');
  const schools = useMemo(() => institutions.filter((i) => i.type === 'school').map((i) => ({ value: i.id, label: i.name })), [institutions]);
  const universities = useMemo(() => institutions.filter((i) => i.type === 'university').map((i) => ({ value: i.id, label: i.name })), [institutions]);

  const refused = reason && reason !== 'no_membership' ? errorMessage(new AppError(reason)) : '';

  async function next() {
    setError('');
    if (reason) router.setParams({ reason: undefined });
    const iso = parseDob(dob);
    if (code.trim().length < 6) return setError('Please enter the Key exactly as you received it.');
    if (!first.trim() || !last.trim()) return setError('Please enter your first and last name.');
    if (!iso) return setError('Please enter your date of birth as DD/MM/YYYY.');
    if (!isOldEnough(iso)) return setError(`${cfg.APP_NAME} is for people aged ${cfg.MIN_AGE} and over.`);
    if (!school && !university) return setError('Please choose your school or university.');
    const num = (s: string) => (s ? Number(s) : null);
    const draft: KeyDraft = {
      kind: 'key', code: code.trim().toUpperCase(), first_name: first.trim(), last_name: last.trim(), date_of_birth: iso,
      school_id: school, school_year_from: school ? num(sFrom) : null, school_year_to: school ? num(sTo) : null,
      university_id: university, university_year_from: university ? num(uFrom) : null, university_year_to: university ? num(uTo) : null,
    };
    if ((school && (!draft.school_year_from || !draft.school_year_to)) || (university && (!draft.university_year_from || !draft.university_year_to))) {
      return setError('Please enter the years you attended.');
    }
    setDraft(draft);
    if (session) {
      try {
        await submitDraft(draft);
        setDraft(null);
        await refresh(); // an accepted Key goes straight on to setup
      } catch (e) {
        setError(errorMessage(e));
        // The Key may already have worked on an earlier try: catch up with the server.
        const failed = errorCode(e);
        if (RELOAD_AFTER.includes(failed)) {
          await refresh();
          if (failed === 'application_pending') showPending();
        }
      }
      return;
    }
    router.push('/email');
  }

  return (
    <Screen>
      <Header back={stage === 'waiting' ? 'Back' : 'Back to the gate'} eyebrow="Invitation" title="I was sent a Key" />
      <Body muted>A Key lets you skip the request. It works once and expires after a few days.</Body>
      <Field label="Key" placeholder="8 letters and numbers" value={code} onChangeText={setCode} autoCapitalize="characters"
        autoCorrect={false} maxLength={12} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Field label="First name" value={first} onChangeText={setFirst} /></View>
        <View style={{ flex: 1 }}><Field label="Last name" value={last} onChangeText={setLast} /></View>
      </View>
      <Field label="Date of birth" placeholder="DD/MM/YYYY" value={dob} onChangeText={setDob} keyboardType="numbers-and-punctuation" />
      <Picker label="School" placeholder="Choose your school" options={schools} value={school} onChange={setSchool} allowNone noneLabel="No listed school" />
      {school ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field placeholder="From" value={sFrom} onChangeText={setSFrom} keyboardType="number-pad" maxLength={4} /></View>
          <View style={{ flex: 1 }}><Field placeholder="To" value={sTo} onChangeText={setSTo} keyboardType="number-pad" maxLength={4} /></View>
        </View>
      ) : null}
      <Picker label="University" placeholder="Choose your university" options={universities} value={university} onChange={setUniversity} allowNone noneLabel="None" />
      {university ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field placeholder="From" value={uFrom} onChangeText={setUFrom} keyboardType="number-pad" maxLength={4} /></View>
          <View style={{ flex: 1 }}><Field placeholder="To" value={uTo} onChangeText={setUTo} keyboardType="number-pad" maxLength={4} /></View>
        </View>
      ) : null}
      <Eyebrow>At least one of the two</Eyebrow>
      <ErrorText>{error || refused}</ErrorText>
      <Button label="Continue" onPress={next} />
      <Body small muted style={{ textAlign: 'center' }}>
        {'By continuing you agree to the '}
        <Text accessibilityRole="link" style={{ color: c.accent, textDecorationLine: 'underline' }}
          onPress={() => Linking.openURL(cfg.TERMS_URL).catch(() => {})}>Terms</Text>
        {' and '}
        <Text accessibilityRole="link" style={{ color: c.accent, textDecorationLine: 'underline' }}
          onPress={() => Linking.openURL(cfg.PRIVACY_URL).catch(() => {})}>Privacy Policy</Text>
        .
      </Body>
    </Screen>
  );
}
