import { StyleSheet, View } from 'react-native';
import { Button, HelperText, List, SegmentedButtons, TextInput } from 'react-native-paper';

import { SwitchRow } from '@/components/ControlRow';
import { useStrings } from '@/lib/i18n';
import { limitsDate, optionLabel } from '@/lib/searchText';
import type { SearchChoices, SearchForm, SearchOption } from '@/models/types';

import { ChoiceRow, type Choice } from './ChoiceRow';
import { ForumPicker } from './ForumPicker';

/** The length the form's own fields allow. */
export const MAX_FIELD_LENGTH = 100;

interface Props {
  form: SearchForm;
  choices: SearchChoices;
  onChange: (change: Partial<SearchChoices>) => void;
  memberName: string;
  onMemberNameChange: (name: string) => void;
  changed: boolean;
  onReset: () => void;
}

export function AdvancedSearch(props: Props) {
  const { form, choices, onChange, memberName, onMemberNameChange, changed, onReset } = props;
  const strings = useStrings();
  const labelled = (set: Parameters<typeof optionLabel>[0], options: SearchOption[]): Choice[] =>
    options.map((option) => ({
      value: option.value,
      label: optionLabel(set, option, strings),
    }));
  return (
    <View testID="advanced-search">
      <View style={styles.field}>
        <TextInput
          mode="outlined"
          testID="search-member"
          label={strings.search.memberName}
          value={memberName}
          onChangeText={onMemberNameChange}
          maxLength={MAX_FIELD_LENGTH}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
        />
        <HelperText type="info">{strings.search.memberNameHint}</HelperText>
      </View>
      <ForumPicker
        forums={form.forums}
        selected={choices.forums}
        onChange={(forums) => onChange({ forums })}
      />
      {form.hasSubforumsOption ? (
        <SwitchRow
          title={strings.search.includeSubforums}
          value={choices.includeSubforums}
          onChange={(includeSubforums) => onChange({ includeSubforums })}
        />
      ) : null}
      <Segments
        title={strings.search.searchIn}
        choices={labelled('searchIn', form.searchIn)}
        value={choices.searchIn}
        onChange={(searchIn) => onChange({ searchIn })}
      />
      <Segments
        title={strings.search.resultType}
        choices={labelled('resultType', form.resultTypes)}
        value={choices.resultType}
        onChange={(resultType) => onChange({ resultType })}
      />
      <ChoiceRow
        title={strings.search.date}
        choices={labelled('days', form.days)}
        value={choices.days}
        onChange={(days) => onChange({ days })}
      />
      {limitsDate(choices.days) ? (
        <Segments
          choices={labelled('dayDirection', form.dayDirections)}
          value={choices.dayDirection}
          onChange={(dayDirection) => onChange({ dayDirection })}
        />
      ) : null}
      <ChoiceRow
        title={strings.search.sortBy}
        choices={labelled('sortKey', form.sortKeys)}
        value={choices.sortKey}
        onChange={(sortKey) => onChange({ sortKey })}
      />
      <Segments
        choices={labelled('sortOrder', form.sortOrders)}
        value={choices.sortOrder}
        onChange={(sortOrder) => onChange({ sortOrder })}
      />
      <Button icon="restore" disabled={!changed} style={styles.reset} onPress={onReset}>
        {strings.search.reset}
      </Button>
    </View>
  );
}

interface SegmentsProps {
  title?: string;
  choices: Choice[];
  value: string;
  onChange: (value: string) => void;
}

function Segments({ title, choices, value, onChange }: SegmentsProps) {
  if (choices.length === 0) return null;
  return (
    <>
      {title ? <List.Subheader>{title}</List.Subheader> : null}
      <SegmentedButtons
        style={styles.segments}
        value={value}
        onValueChange={onChange}
        buttons={choices.map((choice) => ({ ...choice, showSelectedCheck: true }))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  field: { paddingHorizontal: 16 },
  segments: { marginHorizontal: 16, marginBottom: 8 },
  reset: { marginTop: 8, alignSelf: 'center' },
});
