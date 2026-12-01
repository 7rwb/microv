import React, { useState } from 'react';
import { Platform, Share, Text } from 'react-native';
import { parseBackup, useStore } from '../store';
import { C } from '../theme';
import { Button, Card, Field, H1, H2, Screen, num, s } from '../ui';

const RESULT = {
  logged: 'Logged.',
  duplicate: 'Already logged, skipped.',
  not_a_transaction: 'Not recognised as a transaction.',
};

const LINK =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}#sms=`
    : 'microv://sms?text=';

export function Settings() {
  const { state, dispatch, ingestSms, ingestBatch } = useStore();
  const [sms, setSms] = useState('');
  const [result, setResult] = useState('');
  const [day, setDay] = useState(String(state.cycleStartDay));
  const [usd, setUsd] = useState(String(state.fx.USD));
  const [eur, setEur] = useState(String(state.fx.EUR));
  const [confirmReset, setConfirmReset] = useState(false);
  const [backup, setBackup] = useState('');
  const [importMsg, setImportMsg] = useState('');

  return (
    <Screen>
      <H1>Settings</H1>

      <Card>
        <H2>Automatic bank SMS</H2>
        <Text style={[s.dim, { marginTop: 8, lineHeight: 20 }]}>
          iPhones do not let apps or websites read messages, so a Shortcut hands each bank SMS to MicroV:{'\n\n'}
          1. Shortcuts app → Automation → New → Message.{'\n'}
          2. Sender: EI SMS. Choose Run Immediately.{'\n'}
          3. Add action URL Encode, input: Shortcut Input → Content.{'\n'}
          4. Add action Open URLs with: {LINK}[URL Encoded Text]{'\n'}
          5. Repeat once for the xCube sender.{'\n\n'}
          The phone must be unlocked for MicroV to open; messages that arrive while locked can be pasted below.
          {Platform.OS === 'web' ? ' Always open MicroV in Safari itself: a Home Screen icon keeps a separate copy of your data.' : ''}
        </Text>
      </Card>

      <Card>
        <H2>Paste an SMS</H2>
        <Text style={[s.dim, { marginVertical: 8 }]}>For testing, or to add a message the Shortcut missed.</Text>
        <Field label="Message text" value={sms} onChangeText={(t) => { setSms(t); setResult(''); }} multiline placeholder="Paste the bank message here" />
        <Button
          title="Log it"
          onPress={() => {
            if (!sms.trim()) return;
            if (/={5,}/.test(sms)) {
              const { logged, total } = ingestBatch(sms);
              setResult(`${logged} of ${total} messages were new transactions.`);
              setSms('');
              return;
            }
            const r = ingestSms(sms);
            setResult(RESULT[r]);
            if (r === 'logged') setSms('');
          }}
        />
        {result ? <Text style={[s.dim, { marginTop: 10, color: result === RESULT.logged ? C.accent : C.warn }]}>{result}</Text> : null}
      </Card>

      <Card>
        <H2>Budget month</H2>
        <Text style={[s.dim, { marginVertical: 8 }]}>The day of the month your budget resets, usually salary day (1 to 28).</Text>
        <Field label="Start day" value={day} onChangeText={setDay} numeric />
        <Field label="USD to AED" value={usd} onChangeText={setUsd} numeric />
        <Field label="EUR to AED" value={eur} onChangeText={setEur} numeric />
        <Button
          title="Save"
          kind="ghost"
          onPress={() => {
            const startDay = Math.min(28, Math.max(1, Math.round(num(day)) || 1));
            setDay(String(startDay));
            dispatch({ type: 'set', patch: { cycleStartDay: startDay, fx: { AED: 1, USD: num(usd) || 3.6725, EUR: num(eur) || 4 } } });
          }}
        />
      </Card>

      <Card>
        <H2>Data</H2>
        <Text style={[s.dim, { marginVertical: 8 }]}>
          Everything stays on this phone. {state.transactions.length} transactions, {Object.keys(state.merchantRules).length} learned merchants.
        </Text>
        <Button
          title="Export backup"
          kind="ghost"
          onPress={() => {
            const json = JSON.stringify(state);
            if (Platform.OS === 'web') {
              const a = document.createElement('a');
              a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
              a.download = `microv-backup-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(a.href);
            } else Share.share({ message: json }).catch(() => {});
          }}
        />
        <Field label="Import" value={backup} onChangeText={(t) => { setBackup(t); setImportMsg(''); }} multiline placeholder="Paste a backup or setup file here" />
        <Button
          title="Import (replaces current data)"
          kind="ghost"
          onPress={() => {
            const data = parseBackup(backup);
            if (!data) return setImportMsg('That is not a MicroV backup.');
            dispatch({ type: 'load', state: data });
            setBackup('');
            setImportMsg('Imported.');
          }}
        />
        {importMsg ? <Text style={[s.dim, { marginTop: 10, color: importMsg === 'Imported.' ? C.accent : C.warn }]}>{importMsg}</Text> : null}
        <Button
          title={confirmReset ? 'Tap again to erase everything' : 'Erase all data'}
          kind="danger"
          onPress={() => {
            if (!confirmReset) return setConfirmReset(true);
            dispatch({ type: 'reset' });
            setConfirmReset(false);
          }}
        />
      </Card>
    </Screen>
  );
}
