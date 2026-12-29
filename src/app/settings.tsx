import { Stack } from 'expo-router';
import { ScrollView } from 'react-native';
import { List, RadioButton } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RadioRow, SwitchRow } from '@/components/ControlRow';
import { LANGUAGE_NAMES, useStrings } from '@/lib/i18n';
import { LANGUAGES, settings, TIME_ZONES, useSetting } from '@/lib/settings';

export default function SettingsScreen() {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const language = useSetting('language');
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
        <List.Section title={strings.settings.language}>
          {LANGUAGES.map((option) => (
            <RadioButton.Item
              key={option}
              value={option}
              label={LANGUAGE_NAMES[option]}
              status={language === option ? 'checked' : 'unchecked'}
              onPress={() => void settings.set('language', option)}
            />
          ))}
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
          <List.Subheader>{strings.settings.timeZone.title}</List.Subheader>
          {TIME_ZONES.map((option) => (
            <RadioRow
              key={option}
              title={strings.settings.timeZone[option]}
              description={strings.settings.timeZone[`${option}Description`]}
              value={option}
              checked={timeZone === option}
              onSelect={() => void settings.set('timeZone', option)}
            />
          ))}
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
