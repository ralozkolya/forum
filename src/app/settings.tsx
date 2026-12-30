import { Stack } from 'expo-router';
import { ScrollView } from 'react-native';
import { List } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DropdownRow, LinkRow, SwitchRow } from '@/components/ControlRow';
import { LANGUAGE_NAMES, useStrings } from '@/lib/i18n';
import { openSystemSettings } from '@/lib/navigation';
import { LANGUAGES, settings, THEMES, TIME_ZONES, useSetting } from '@/lib/settings';

export default function SettingsScreen() {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const language = useSetting('language');
  const theme = useSetting('theme');
  const facebookDirectPlay = useSetting('facebookDirectPlay');
  const autoExpandTweets = useSetting('autoExpandTweets');
  const autoExpandTiktok = useSetting('autoExpandTiktok');
  const clock24 = useSetting('clock24');
  const relativeTimes = useSetting('relativeTimes');
  const timeZone = useSetting('timeZone');
  const pollResultsBeforeVoting = useSetting('pollResultsBeforeVoting');
  return (
    <>
      <Stack.Screen options={{ title: strings.settings.title }} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom }}>
        <List.Section title={strings.settings.general}>
          <DropdownRow
            title={strings.settings.language}
            value={language}
            options={LANGUAGES.map((value) => ({ value, label: LANGUAGE_NAMES[value] }))}
            onSelect={(value) => void settings.set('language', value)}
          />
          <DropdownRow
            title={strings.settings.theme.title}
            value={theme}
            options={THEMES.map((value) => ({ value, label: strings.settings.theme[value] }))}
            onSelect={(value) => void settings.set('theme', value)}
          />
          <LinkRow
            title={strings.settings.openLinks}
            description={strings.settings.openLinksHint}
            onPress={() => void openSystemSettings()}
          />
        </List.Section>
        <List.Section title={strings.settings.dateTime}>
          <SwitchRow
            title={strings.settings.clock24.title}
            description={strings.settings.clock24.description}
            value={clock24}
            onChange={(value) => void settings.set('clock24', value)}
          />
          <SwitchRow
            title={strings.settings.relativeTimes.title}
            description={strings.settings.relativeTimes.description}
            value={relativeTimes}
            onChange={(value) => void settings.set('relativeTimes', value)}
          />
          <DropdownRow
            title={strings.settings.timeZone.title}
            description={strings.settings.timeZone[`${timeZone}Description`]}
            value={timeZone}
            options={TIME_ZONES.map((value) => ({
              value,
              label: strings.settings.timeZone[value],
            }))}
            onSelect={(value) => void settings.set('timeZone', value)}
          />
        </List.Section>
        <List.Section title={strings.settings.polls}>
          <SwitchRow
            title={strings.settings.pollResultsBeforeVoting.title}
            description={strings.settings.pollResultsBeforeVoting.description}
            value={pollResultsBeforeVoting}
            onChange={(value) => void settings.set('pollResultsBeforeVoting', value)}
          />
        </List.Section>
        <List.Section title={strings.settings.privacy}>
          <SwitchRow
            title={strings.settings.facebookDirectPlay.title}
            description={strings.settings.facebookDirectPlay.description}
            value={facebookDirectPlay}
            onChange={(value) => void settings.set('facebookDirectPlay', value)}
          />
          <SwitchRow
            title={strings.settings.autoExpandTweets.title}
            description={strings.settings.autoExpandTweets.description}
            value={autoExpandTweets}
            onChange={(value) => void settings.set('autoExpandTweets', value)}
          />
          <SwitchRow
            title={strings.settings.autoExpandTiktok.title}
            description={strings.settings.autoExpandTiktok.description}
            value={autoExpandTiktok}
            onChange={(value) => void settings.set('autoExpandTiktok', value)}
          />
        </List.Section>
      </ScrollView>
    </>
  );
}
