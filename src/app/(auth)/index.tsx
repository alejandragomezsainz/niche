// Screen 1 — the gate. Apply by school (one vouch) or by university (five acceptances).
import { useMemo, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { BackLink, Body, Button, ErrorText, Eyebrow, Field, Screen, Segmented, Title } from '@/components/ui';
import { Picker } from '@/components/Picker';
import { useInstitutions } from '@/lib/reference';
import { cfg } from '@/lib/config';
import { isOldEnough, parseDob } from '@/lib/age';
import { setDraft, type ApplicationDraft } from '@/lib/draft';
import { useSession } from '@/lib/session';
import { errorCode, RELOAD_AFTER, submitDraft, useShowPending } from '@/lib/joining';
import { errorMessage } from '@/lib/errors';
import { AppError } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';

export default function Gate() {
  const { session, me, stage, refresh } = useSession();
  const { c } = useTheme();
  const showPending = useShowPending();
  // Set by the code screen when someone signed in without a profile, or their request was refused.
  // It is cleared on the next try, so a later refusal (from the code screen again) still shows.
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const { data: institutions = [] } = useInstitutions();
  const [route, setRoute] = useState<'school' | 'university'>('school');
  const [first, setFirst] = useState(me?.first_name ?? '');
  const [last, setLast] = useState(me?.last_name ?? '');
  const [dob, setDob] = useState('');
  const [school, setSchool] = useState<number | null>(null);
  const [university, setUniversity] = useState<number | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [professor, setProfessor] = useState('');
  const [error, setError] = useState('');

  const schools = useMemo(() => institutions.filter((i) => i.type === 'school').map((i) => ({ value: i.id, label: i.name, sub: i.country })), [institutions]);
  const universities = useMemo(() => institutions.filter((i) => i.type === 'university').map((i) => ({ value: i.id, label: i.name, sub: i.country })), [institutions]);

  const refused = reason && reason !== 'no_membership' ? errorMessage(new AppError(reason)) : '';

  async function requestEntry() {
    setError('');
    if (reason) router.setParams({ reason: undefined });
    const iso = parseDob(dob);
    if (!first.trim() || !last.trim()) return setError('Please enter your first and last name.');
    if (!iso) return setError('Please enter your date of birth as DD/MM/YYYY.');
    if (!isOldEnough(iso)) return setError(`${cfg.APP_NAME} is for people aged ${cfg.MIN_AGE} and over.`);
    const institution = route === 'school' ? school : university;
    if (!institution) return setError(route === 'school' ? 'Please choose your school.' : 'Please choose your university.');
    const yFrom = Number(from), yTo = Number(to), now = new Date().getFullYear();
    if (!yFrom || !yTo || yFrom > yTo || yFrom < 1940 || yTo > now) return setError('Please check the years you attended.');
    if (route === 'school' && professor.trim().length < 2) return setError('Please name one professor.');

    const draft: ApplicationDraft = {
      kind: 'apply', first_name: first.trim(), last_name: last.trim(), date_of_birth: iso, route,
      institution_id: institution, year_from: yFrom, year_to: yTo,
      university_id: route === 'school' ? university : null,
      professor_name: route === 'school' ? professor.trim() : null, named_members: [],
    };
    setDraft(draft);
    if (session) {
      // Already signed in: the app was closed mid-way, or they are applying again from the
      // pending screen. No new code is needed.
      try {
        await submitDraft(draft);
        setDraft(null);
        await refresh();
        showPending();
      } catch (e) {
        setError(errorMessage(e));
        // The request may already have gone through on an earlier try: catch up with the server.
        const code = errorCode(e);
        if (RELOAD_AFTER.includes(code)) {
          await refresh();
          if (code === 'application_pending') showPending();
        }
      }
      return;
    }
    router.push('/email');
  }

  return (
    <Screen>
      {stage === 'waiting' ? <View style={{ marginTop: 8 }}><BackLink label="Back" /></View> : null}
      <View style={{ marginTop: stage === 'waiting' ? 8 : 24, gap: 2 }}>
        <Title size={40}>{cfg.APP_NAME}</Title>
        <Eyebrow>Members only</Eyebrow>
      </View>
      <Body muted>
        {route === 'school'
          ? `Alumni only, ${cfg.MIN_AGE} and over. One member from your school vouches for you.`
          : `Joining through your university: ${cfg.UNIVERSITY_ACCEPTANCES_REQUIRED} members from it must each accept you.`}
      </Body>
      {reason === 'no_membership' ? (
        <Body small muted>There is no membership for this email yet. You can request entry below.</Body>
      ) : null}
      <Segmented value={route} onChange={setRoute}
        options={[{ value: 'school', label: 'My school' }, { value: 'university', label: 'My university' }]} />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Field label="First name" value={first} onChangeText={setFirst} autoComplete="given-name" textContentType="givenName" /></View>
        <View style={{ flex: 1 }}><Field label="Last name" value={last} onChangeText={setLast} autoComplete="family-name" textContentType="familyName" /></View>
      </View>
      <Field label="Date of birth" placeholder="DD/MM/YYYY" value={dob} onChangeText={setDob} keyboardType="numbers-and-punctuation"
        autoComplete="birthdate-full" hint={`You must be ${cfg.MIN_AGE} or over.`} />

      {route === 'school' ? (
        <>
          <Picker label="School" placeholder="Choose your school" options={schools} value={school} onChange={setSchool} />
          <Picker label="University · optional" placeholder="None yet" options={universities} value={university}
            onChange={setUniversity} allowNone noneLabel="None yet" />
        </>
      ) : (
        <Picker label="University" placeholder="Choose your university" options={universities} value={university} onChange={setUniversity} />
      )}

      <Eyebrow>Years you attended</Eyebrow>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: -8 }}>
        <View style={{ flex: 1 }}><Field placeholder="From" value={from} onChangeText={setFrom} keyboardType="number-pad" maxLength={4} /></View>
        <View style={{ flex: 1 }}><Field placeholder="To" value={to} onChangeText={setTo} keyboardType="number-pad" maxLength={4} /></View>
      </View>

      {route === 'school' ? (
        <Field label="Name one professor" placeholder="Surname" value={professor} onChangeText={setProfessor}
          hint="Shown to the member who vouches for you." />
      ) : (
        <Body small muted>{`Your request goes to members of your university. ${cfg.UNIVERSITY_ACCEPTANCES_REQUIRED} must accept. Those who don't are never shown to you.`}</Body>
      )}

      <ErrorText>{error || refused}</ErrorText>
      <Button label="Request entry" onPress={requestEntry} style={{ marginTop: 8 }} />
      <Button kind="link" label="I was sent a Key" onPress={() => router.push('/key')} />
      {!session ? <Button kind="link" label="Already a member? Sign in" onPress={() => { setDraft({ kind: 'signin' }); router.push('/email'); }} /> : null}
      <Body small muted style={{ textAlign: 'center' }}>
        {'By requesting entry you agree to the '}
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
