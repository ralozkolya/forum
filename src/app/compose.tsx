import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TextInput as NativeTextInput,
  View,
  type HostInstance,
  type TextInputInstance,
} from 'react-native';
import { IconButton, Text, TextInput, Tooltip, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { postingTarget, type PostingTarget } from '@/api/actionUrl';
import { memberSession } from '@/api/memberSession';
import {
  draftProblem,
  fetchPreview,
  sendPost,
  type Draft,
  type PostResult,
  type PreviewResult,
} from '@/api/posting';
import { BlockPathContext } from '@/components/body/bodyContext';
import { PostBody } from '@/components/body/PostBody';
import { DiscardDialog } from '@/components/posting/DiscardDialog';
import { FormatToolbar, type Edit } from '@/components/posting/FormatToolbar';
import { EmptyState, ErrorState, InlineError, LoadingState } from '@/components/states';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { usePostingForm } from '@/hooks/usePostingForm';
import type { TextSelection } from '@/lib/bbcode';
import { draftKey, getDraft, keepDraft } from '@/lib/drafts';
import { getStrings, useStrings } from '@/lib/i18n';
import { openVerification } from '@/lib/navigation';
import { showPosted } from '@/lib/posting';
import { snackbarMessage, useStore } from '@/lib/store';
import type { Strings } from '@/lib/strings';
import { ForumError, type BlockNode, type PostingForm } from '@/models/types';

const titleOf = (target: PostingTarget | null, { posting }: Strings) =>
  target?.kind === 'newTopic' ? posting.newTopic : posting.reply;

export default function ComposeScreen() {
  const strings = useStrings();
  const { link = '' } = useLocalSearchParams<{ link: string }>();
  const target = postingTarget(link);
  const member = useStore(memberSession.store);
  const { data: form, error, isFetching, refetch } = usePostingForm(link);

  if (member && target && form) {
    const key = draftKey(member.id, target);
    return <Editor key={key} link={link} target={target} form={form} storedAs={key} />;
  }
  return (
    <>
      <Stack.Screen options={{ title: titleOf(target, strings) }} />
      {!member ? (
        <EmptyState message={strings.errors.no_permission} />
      ) : !error || isFetching ? (
        <LoadingState />
      ) : isAnswer(error) ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <InlineError
          message={strings.posting.formFailed}
          error={error}
          onRetry={() => void refetch()}
        />
      )}
    </>
  );
}

/** Whether the forum itself said why there is no form, such as that the topic is closed. */
const isAnswer = (error: Error) =>
  error instanceof ForumError && ['no_permission', 'not_found', 'site_message'].includes(error.kind);

type Action = 'post' | 'preview';
type Problem = NonNullable<ReturnType<typeof draftProblem>>;
type Failure =
  | { kind: Problem }
  | { action: Action } & Exclude<PostResult | PreviewResult, { kind: 'posted' | 'preview' }>;

const emptyDraft = (form: PostingForm): Draft => ({
  title: form.title?.value ?? '',
  description: form.description?.value ?? '',
  quote: form.quote?.value ?? null,
  text: form.message.value,
});

const isWritten = (draft: Draft, empty: Draft) =>
  (['title', 'description', 'quote', 'text'] as const).some(
    (name) => (draft[name] ?? '').trim() !== (empty[name] ?? '').trim(),
  );

interface EditorProps {
  link: string;
  target: PostingTarget;
  form: PostingForm;
  /** The key of the unsent text. */
  storedAs: string;
}

function Editor({ link, target, form, storedAs }: EditorProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const keyboardVisible = useKeyboardVisible();
  const [draft, setDraft] = useState(() => getDraft(storedAs) ?? emptyDraft(form));
  const [running, setRunning] = useState<Action | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [preview, setPreview] = useState<BlockNode[] | null>(null);
  const [leave, setLeave] = useState<(() => void) | null>(null);
  const [finished, setFinished] = useState(false);
  // Only for the render after a button changed the text: a selection that stays set would fight
  // the member's own typing.
  const [forced, setForced] = useState<TextSelection | undefined>(undefined);
  const selection = useRef<TextSelection>({ start: draft.text.length, end: draft.text.length });
  const input = useRef<TextInputInstance>(null);
  const screen = useRef<HostInstance>(null);
  const [top, setTop] = useState(0);
  // Unlike the state, it also stops a second press that comes before the next render.
  const busy = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const written = isWritten(draft, emptyDraft(form));
  const allowLeaving = usePreventRemove(
    !finished && (written || running !== null || preview !== null),
    ({ repeat }) => {
      if (running) return;
      if (preview) setPreview(null);
      else
        setLeave(() => () => {
          setFinished(true);
          repeat();
        });
    },
  );

  const change = (changes: Partial<Draft>) => {
    const next = { ...draft, ...changes };
    setDraft(next);
    keepDraft(storedAs, isWritten(next, emptyDraft(form)) ? next : null);
  };

  const applyEdit = (edit: Edit) => {
    const result = edit(draft.text, selection.current);
    selection.current = result.selection;
    change({ text: result.text });
    setForced(result.selection);
    input.current?.focus();
  };

  const run = async (action: Action) => {
    if (busy.current) return;
    const problem = draftProblem(form, draft);
    if (problem) {
      setFailure({ kind: problem });
      return;
    }
    busy.current = true;
    Keyboard.dismiss();
    setRunning(action);
    setFailure(null);
    setPreview(null);
    const posting = { link, form, draft };
    const result = await (action === 'post' ? sendPost(posting) : fetchPreview(posting));
    if (result.kind === 'posted') {
      keepDraft(storedAs, null);
      if (mounted.current) {
        setFinished(true);
        allowLeaving();
        showPosted(queryClient, target, result);
      } else {
        const { posted, topicCreated } = getStrings().posting;
        snackbarMessage.set(target.kind === 'newTopic' ? topicCreated : posted);
      }
      return;
    }
    if (!mounted.current) {
      if (action === 'post') {
        const { failed, unsure } = getStrings().posting;
        snackbarMessage.set(result.kind === 'unsure' ? unsure : failed);
      }
      return;
    }
    busy.current = false;
    setRunning(null);
    if (result.kind === 'preview') {
      setPreview(result.body);
      return;
    }
    setFailure({ action, ...result });
    // After the check the member decides whether to press the button again.
    if (result.kind === 'blocked' && !result.afterVerification) openVerification(result.url);
  };

  const editable = running === null;
  const fieldStyle = [
    styles.input,
    { color: colors.onSurface, borderColor: colors.outlineVariant },
  ];
  return (
    <>
      <Stack.Screen
        options={{
          title: preview ? strings.posting.preview : titleOf(target, strings),
          headerRight: () => (
            <>
              {form.preview && !preview ? (
                <Tooltip title={strings.posting.preview}>
                  <IconButton
                    icon="eye-outline"
                    accessibilityLabel={strings.posting.preview}
                    disabled={!editable}
                    loading={running === 'preview'}
                    onPress={() => void run('preview')}
                  />
                </Tooltip>
              ) : null}
              <Tooltip title={strings.posting.send}>
                <IconButton
                  icon="send"
                  iconColor={colors.primary}
                  accessibilityLabel={strings.posting.send}
                  disabled={!editable}
                  loading={running === 'post'}
                  onPress={() => void run('post')}
                />
              </Tooltip>
            </>
          ),
        }}
      />
      <View
        ref={screen}
        style={[styles.fill, preview && styles.hidden]}
        onLayout={() => screen.current?.measureInWindow((_x, y) => setTop(y || 0))}
      >
        <KeyboardAvoidingView
          style={styles.fill}
          behavior="padding"
          keyboardVerticalOffset={top}
        >
          <ScrollView
            style={styles.fill}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <Text variant="titleMedium" numberOfLines={2}>
              {form.subject}
            </Text>
            {form.title ? (
              <TextInput
                mode="outlined"
                dense
                testID="posting-title"
                label={strings.posting.topicTitle}
                value={draft.title}
                onChangeText={(title) => change({ title })}
                maxLength={form.title.maxLength ?? undefined}
                editable={editable}
              />
            ) : null}
            {form.description ? (
              <TextInput
                mode="outlined"
                dense
                testID="posting-description"
                label={strings.posting.topicDescription}
                value={draft.description}
                onChangeText={(description) => change({ description })}
                maxLength={form.description.maxLength ?? undefined}
                editable={editable}
              />
            ) : null}
            {form.quote ? (
              <View style={styles.quote}>
                <Text variant="labelMedium" style={{ color: colors.onSurfaceVariant }}>
                  {strings.posting.quoteTag}
                </Text>
                <NativeTextInput
                  testID="posting-quote"
                  accessibilityLabel={strings.posting.quoteTag}
                  value={draft.quote ?? ''}
                  onChangeText={(quote) => change({ quote })}
                  editable={editable}
                  multiline
                  textAlignVertical="top"
                  style={[fieldStyle, styles.quoteInput, { borderLeftColor: colors.primary }]}
                />
              </View>
            ) : null}
            <NativeTextInput
              ref={input}
              testID="posting-text"
              accessibilityLabel={strings.posting.message}
              placeholder={strings.posting.message}
              placeholderTextColor={colors.onSurfaceVariant}
              value={draft.text}
              selection={forced}
              onChangeText={(text) => {
                setForced(undefined);
                change({ text });
              }}
              onSelectionChange={({ nativeEvent }) => {
                selection.current = nativeEvent.selection;
                setForced(undefined);
              }}
              maxLength={form.message.maxLength ?? undefined}
              editable={editable}
              multiline
              textAlignVertical="top"
              style={[fieldStyle, styles.text]}
            />
          </ScrollView>
          {failure ? <FailureText failure={failure} /> : null}
          <View
            style={{
              backgroundColor: colors.elevation.level2,
              paddingBottom: keyboardVisible ? 0 : insets.bottom,
            }}
          >
            <FormatToolbar form={form} disabled={!editable} onEdit={applyEdit} />
          </View>
        </KeyboardAvoidingView>
      </View>
      {preview ? (
        <ScrollView
          testID="posting-preview"
          contentContainerStyle={[styles.content, { paddingBottom: 16 + insets.bottom }]}
        >
          <BlockPathContext value="preview">
            <PostBody blocks={preview} />
          </BlockPathContext>
        </ScrollView>
      ) : null}
      {leave ? (
        <DiscardDialog
          onKeep={() => setLeave(null)}
          onDiscard={() => {
            keepDraft(storedAs, null);
            leave();
          }}
        />
      ) : null}
    </>
  );
}

function failureText(failure: Failure, strings: Strings): string {
  const { posting } = strings;
  switch (failure.kind) {
    case 'empty':
    case 'titleNeeded':
      return posting[failure.kind];
    case 'unsure':
      return posting.unsure;
    case 'flood':
      return posting.wait(failure.seconds);
    case 'blocked':
      if (failure.afterVerification) return strings.stillBlocked;
  }
  const failed = failure.action === 'post' ? posting.failed : posting.previewFailed;
  return failure.kind === 'refused' && failure.message ? `${failed}\n${failure.message}` : failed;
}

function FailureText({ failure }: { failure: Failure }) {
  const strings = useStrings();
  const { colors } = useTheme();
  return (
    <Text
      variant="bodyMedium"
      accessibilityLiveRegion="polite"
      style={[styles.failure, { color: colors.error }]}
    >
      {failureText(failure, strings)}
    </Text>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
  content: { flexGrow: 1, padding: 16, gap: 12 },
  input: { borderWidth: 1, borderRadius: 4, padding: 12, fontSize: 16 },
  quote: { gap: 4 },
  quoteInput: { maxHeight: 120, borderLeftWidth: 4 },
  // Fills what is left of the screen and scrolls inside itself.
  text: { flex: 1, minHeight: 160 },
  failure: { paddingHorizontal: 16, paddingVertical: 8 },
});
