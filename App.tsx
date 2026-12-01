import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Assets } from './src/screens/Assets';
import { Budget } from './src/screens/Budget';
import { Dashboard } from './src/screens/Dashboard';
import { Invest } from './src/screens/Invest';
import { Logs } from './src/screens/Logs';
import { Settings } from './src/screens/Settings';
import { parseBackup, StoreProvider, useStore } from './src/store';
import { C } from './src/theme';

const TABS = [
  { id: 'home', label: 'Home', Screen: Dashboard },
  { id: 'logs', label: 'Logs', Screen: Logs },
  { id: 'budget', label: 'Budget', Screen: Budget },
  { id: 'invest', label: 'Invest', Screen: Invest },
  { id: 'assets', label: 'Assets', Screen: Assets },
] as const;
type TabId = (typeof TABS)[number]['id'] | 'settings';

/**
 * Pull the SMS text out of the link the Shortcut opens.
 * Web: https://<site>/#sms=<encoded text>. The part after # never leaves the phone, so the
 * message is not sent to (or logged by) the web host. Installed app: microv://sms?text=...
 */
export function smsFromUrl(url: string | null): string | null {
  if (!url) return null;
  // #b64=<Base64 of the UTF-8 text>: only letters, digits, + / =, so Shortcuts always accepts it as a URL
  // (percent-encoded Arabic is three times longer and Shortcuts can refuse to treat it as one).
  const b64 = url.match(/#b64=(.*)$/s);
  if (b64) {
    try {
      const clean = decodeURIComponent(b64[1]).replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
      const bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
      const text = new TextDecoder('utf-8').decode(bytes);
      return text.trim() ? text : null;
    } catch {
      return null;
    }
  }
  const hash = url.match(/#sms=(.*)$/s);
  if (hash) {
    try {
      const text = decodeURIComponent(hash[1].replace(/\+/g, ' '));
      return text.trim() ? text : null;
    } catch {
      return null;
    }
  }
  const { hostname, path, queryParams } = Linking.parse(url);
  if (hostname !== 'sms' && path !== 'sms') return null;
  const text = queryParams?.text;
  return typeof text === 'string' && text.trim() ? text : null;
}

function Shell() {
  const { ready, ingestBatch, state, dispatch } = useStore();
  const [tab, setTab] = useState<TabId>('home');
  const [toast, setToast] = useState('');
  /** Shown when a hand-over arrived but produced nothing, so the Shortcut can be fixed without guessing. */
  const [report, setReport] = useState('');
  const nativeUrl = Linking.useURL();
  const [webUrl, setWebUrl] = useState(() => (Platform.OS === 'web' ? window.location.href : null));
  const url = Platform.OS === 'web' ? webUrl : nativeUrl;
  const handled = useRef<string | null>(null);

  // Safari reuses the open tab when the Shortcut fires again, so watch the # part for new messages.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onHash = () => setWebUrl(window.location.href);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!ready || !url || handled.current === url) return;
    // One-tap setup link: <site>/#setup=<encoded plan>. Only applies to an app with no plan yet.
    const setup = url.match(/#setup=(.*)$/s);
    if (setup) {
      handled.current = url;
      let data: ReturnType<typeof parseBackup> = null;
      try { data = parseBackup(decodeURIComponent(setup[1])); } catch {}
      if (Platform.OS === 'web') window.history.replaceState(null, '', window.location.pathname);
      if (data && state.salary === 0 && state.transactions.length === 0) {
        dispatch({ type: 'load', state: data });
        setToast('Your plan is loaded');
      } else setToast(data ? 'Already set up, link ignored' : 'Setup link is not valid');
      const timer = setTimeout(() => setToast(''), 3000);
      return () => clearTimeout(timer);
    }
    const text = smsFromUrl(url);
    if (!text) {
      const link = url.match(/[#?&%](?:23)?(b64|sms)=(.*)$/s);
      if (link) {
        handled.current = url;
        setReport(
          link[2]
            ? `A hand-over link arrived but its text could not be read (${link[2].length} characters, starts "${link[2].slice(0, 40)}").`
            : 'The Shortcut opened MicroV with an empty hand-over: it found no messages, or the Base64 Encoded bubble is missing from the address.',
        );
      }
      return;
    }
    handled.current = url;
    const { logged, duplicates, unread, total, sample } = ingestBatch(text);
    setReport(
      logged > 0 || (total > 0 && duplicates === total)
        ? ''
        : `Received ${total} message${total === 1 ? '' : 's'} (${text.length} characters): ${duplicates} already logged, ${unread} not recognised as transactions.` +
          (sample ? ` First unrecognised one starts: "${sample.slice(0, 160)}"` : ''),
    );
    // Drop the message from the address bar so it isn't kept in history or re-read on reload.
    if (Platform.OS === 'web') window.history.replaceState(null, '', window.location.pathname);
    setToast(logged === 0 ? 'Nothing new' : logged === 1 ? '1 new transaction' : `${logged} new transactions`);
    setTab('home');
    const timer = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(timer);
  }, [url, ready]);

  if (!ready) return <View style={st.root} />;
  const Active = tab === 'settings' ? Settings : TABS.find((t) => t.id === tab)!.Screen;

  return (
    <SafeAreaView style={st.root} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <View style={st.top}>
        <Text style={st.brand}>MicroV</Text>
        <Pressable onPress={() => setTab(tab === 'settings' ? 'home' : 'settings')} hitSlop={12} accessibilityRole="button">
          <Text style={{ color: tab === 'settings' ? C.accent : C.dim, fontSize: 15 }}>{tab === 'settings' ? 'Done' : 'Settings'}</Text>
        </Pressable>
      </View>
      {report ? (
        <Pressable onPress={() => setReport('')} style={st.report} accessibilityRole="button">
          <Text style={{ color: C.text, fontSize: 14, lineHeight: 20 }}>{report}</Text>
          <Text style={{ color: C.dim, fontSize: 13, marginTop: 6 }}>Tap to hide</Text>
        </Pressable>
      ) : null}
      <Active />
      {toast ? <View style={st.toast}><Text style={{ color: C.text, fontSize: 15 }}>{toast}</Text></View> : null}
      <View style={st.tabWrap} pointerEvents="box-none">
        <View style={st.tabBar}>
          {TABS.map((t) => {
            const on = t.id === tab;
            return (
              <Pressable
                key={t.id}
                onPress={() => setTab(t.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[st.tab, on && st.tabOn]}>
                <Text style={[st.tabText, on && { color: C.text, fontWeight: '600' }]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  top: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 10, paddingBottom: 2, width: '100%', maxWidth: 560, alignSelf: 'center',
  },
  brand: { color: C.text, fontSize: 17, fontWeight: '700', letterSpacing: 0.3 },
  report: {
    marginHorizontal: 16, marginTop: 8, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: C.warn,
    backgroundColor: C.card, maxWidth: 528, alignSelf: 'center', width: '92%',
  },
  tabWrap: { position: 'absolute', left: 0, right: 0, bottom: 22, alignItems: 'center' },
  tabBar: {
    flexDirection: 'row', backgroundColor: C.cardHi, borderRadius: 999, padding: 5,
    borderWidth: 1, borderColor: C.line,
  },
  tab: { paddingVertical: 11, paddingHorizontal: 13, borderRadius: 999, minHeight: 44, justifyContent: 'center' },
  tabOn: { backgroundColor: '#343946' },
  tabText: { color: C.dim, fontSize: 14 },
  toast: {
    position: 'absolute', bottom: 96, alignSelf: 'center', backgroundColor: C.cardHi, borderRadius: 999,
    paddingVertical: 10, paddingHorizontal: 18, borderWidth: 1, borderColor: C.line,
  },
});
