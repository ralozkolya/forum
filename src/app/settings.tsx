import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { List, RadioButton, Switch } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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

interface SwitchRowProps {
  title: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

function SwitchRow({ title, description, value, onChange }: SwitchRowProps) {
  return (
    <ControlRow
      role="switch"
      title={title}
      description={description}
      checked={value}
      onPress={() => onChange(!value)}
    >
      <Switch value={value} />
    </ControlRow>
  );
}

interface RadioRowProps {
  title: string;
  description: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
}

// RadioButton.Item has no description.
function RadioRow({ title, description, value, checked, onSelect }: RadioRowProps) {
  return (
    <ControlRow
      role="radio"
      title={title}
      description={description}
      checked={checked}
      onPress={onSelect}
    >
      <RadioButton value={value} status={checked ? 'checked' : 'unchecked'} />
    </ControlRow>
  );
}

interface ControlRowProps {
  role: 'switch' | 'radio';
  title: string;
  description: string;
  checked: boolean;
  onPress: () => void;
  children: ReactNode;
}

function ControlRow({ role, title, description, checked, onPress, children }: ControlRowProps) {
  return (
    <List.Item
      title={title}
      titleNumberOfLines={0}
      description={description}
      descriptionNumberOfLines={0}
      accessibilityRole={role}
      accessibilityState={{ checked }}
      onPress={onPress}
      right={() => (
        // The row is the control; the switch or radio button only shows its state.
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          style={styles.control}
        >
          {children}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  control: { marginLeft: 16, justifyContent: 'center' },
});
