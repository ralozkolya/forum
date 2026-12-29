import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, List, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { memberSession } from '@/api/memberSession';
import { MIN_WORDS_BYTES, searchProblem, sendSearch, type SearchAnswer } from '@/api/search';
import { AdvancedSearch, MAX_FIELD_LENGTH } from '@/components/search/AdvancedSearch';
import { SearchMessage } from '@/components/search/SearchMessage';
import { InlineError } from '@/components/states';
import { useSearchForm } from '@/hooks/useSearch';
import { useStrings } from '@/lib/i18n';
import { openSearchResults } from '@/lib/navigation';
import { changedOptions, noticeText } from '@/lib/searchText';
import { useStore } from '@/lib/store';
import { ForumError, type SearchChoices } from '@/models/types';

type Problem = Exclude<SearchAnswer, { kind: 'results' }> | { kind: 'tooShort' };

export default function SearchScreen() {
  const strings = useStrings();
  const member = useStore(memberSession.store);
  // Signing in again as the same member has to start over too, after a session that ended.
  const [session, setSession] = useState({ member, number: 0 });
  if (session.member !== member) setSession({ member, number: session.number + 1 });
  return (
    <>
      <Stack.Screen options={{ title: strings.search.title }} />
      {member ? <SearchEditor key={session.number} /> : <SearchMessage notice={{ kind: 'signInNeeded' }} />}
    </>
  );
}

function SearchEditor() {
  const strings = useStrings();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { forum = '' } = useLocalSearchParams<{ forum?: string }>();
  const { data: form, error, isFetching, refetch } = useSearchForm();
  const [words, setWords] = useState('');
  const [memberName, setMemberName] = useState('');
  const [chosen, setChosen] = useState<Partial<SearchChoices>>(() =>
    /^\d+$/.test(forum) ? { forums: [forum] } : {},
  );
  const [expanded, setExpanded] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  // Unlike the state, it also stops a second press that comes before the next render.
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  if (problem?.kind === 'signInNeeded' || isRefused(error)) {
    return <SearchMessage notice={{ kind: 'signInNeeded' }} />;
  }

  const choices = form && {
    ...form.defaults,
    ...chosen,
    // The forum the screen was opened from may not be open to searches.
    forums: (chosen.forums ?? []).filter((value) =>
      form.forums.some((option) => option.value === value),
    ),
  };
  const changed = form && choices ? changedOptions(form, choices, memberName, strings) : [];

  const submit = async () => {
    if (!form || !choices || request.current) return;
    const query = { ...choices, words, memberName };
    const mistake = searchProblem(query);
    if (mistake) {
      setProblem(mistake === 'tooShort' ? { kind: 'tooShort' } : null);
      return;
    }
    Keyboard.dismiss();
    const controller = new AbortController();
    request.current = controller;
    setSending(true);
    setProblem(null);
    const answer = await sendSearch(form, query, controller.signal);
    if (controller.signal.aborted) return;
    request.current = null;
    setSending(false);
    if (answer.kind === 'results') {
      openSearchResults(answer.url, words.trim() || memberName.trim());
    } else {
      setProblem(answer);
    }
  };

  const reset = () => {
    setChosen({});
    setMemberName('');
  };

  const isEmpty = searchProblem({ words, memberName }) === 'empty';
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingBottom: 16 + insets.bottom }}
    >
      <View style={styles.main}>
        <TextInput
          mode="outlined"
          testID="search-words"
          placeholder={strings.search.placeholder}
          accessibilityLabel={strings.search.placeholder}
          value={words}
          onChangeText={setWords}
          maxLength={MAX_FIELD_LENGTH}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => void submit()}
        />
        {problem ? <ProblemText problem={problem} /> : null}
        <Button
          mode="contained"
          disabled={!form || isEmpty || sending}
          loading={sending}
          onPress={() => void submit()}
        >
          {strings.search.title}
        </Button>
      </View>
      {error && !isFetching ? (
        <InlineError
          message={strings.search.formFailed}
          error={error}
          onRetry={() => void refetch()}
        />
      ) : null}
      <List.Item
        title={strings.search.advanced}
        description={changed.length > 0 ? strings.search.changed(changed.join(', ')) : undefined}
        descriptionStyle={{ color: colors.primary }}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        right={(props) => <List.Icon {...props} icon={expanded ? 'chevron-up' : 'chevron-down'} />}
      />
      {!expanded ? null : form && choices ? (
        <AdvancedSearch
          form={form}
          choices={choices}
          onChange={(change) => setChosen((current) => ({ ...current, ...change }))}
          memberName={memberName}
          onMemberNameChange={setMemberName}
          changed={changed.length > 0}
          onReset={reset}
        />
      ) : isFetching ? (
        <ActivityIndicator style={styles.loading} accessibilityLabel={strings.loading} />
      ) : null}
    </ScrollView>
  );
}

const isRefused = (error: unknown) =>
  error instanceof ForumError && error.kind === 'no_permission';

function ProblemText({ problem }: { problem: Problem }) {
  const strings = useStrings();
  const { colors } = useTheme();
  if (problem.kind === 'blocked') {
    const error = new ForumError('blocked', '', problem.url, problem.afterVerification);
    // After the check the user decides whether to search again.
    return <InlineError message={strings.search.failed} error={error} onRetry={() => {}} />;
  }
  const text =
    problem.kind === 'tooShort'
      ? strings.search.tooShort(MIN_WORDS_BYTES)
      : problem.kind === 'failed'
        ? strings.search.failed
        : noticeText(problem, strings);
  return (
    <Text
      variant="bodyMedium"
      accessibilityLiveRegion="polite"
      style={problem.kind === 'nothingFound' ? undefined : { color: colors.error }}
    >
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  main: { padding: 16, gap: 16 },
  loading: { padding: 16 },
});
