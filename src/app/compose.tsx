import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  TextInput as NativeTextInput,
  View,
} from 'react-native';
import { Text, TextInput, useTheme } from 'react-native-paper';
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
import { HeaderAction } from '@/components/posting/HeaderAction';
import { MissingForm } from '@/components/posting/MissingForm';
import { editorStyles, TextEditor } from '@/components/posting/TextEditor';
import { usePostingForm } from '@/hooks/usePostingForm';
import { useWriting } from '@/hooks/useWriting';
import { draftKey } from '@/lib/drafts';
import { getStrings, useStrings } from '@/lib/i18n';
import { openVerification } from '@/lib/navigation';
import { showPosted } from '@/lib/posting';
import { snackbarMessage, useStore } from '@/lib/store';
import type { Strings } from '@/lib/strings';
import type { BlockNode, PostingForm } from '@/models/types';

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
      <MissingForm
        error={error}
        isFetching={isFetching}
        failedMessage={strings.posting.formFailed}
        onRetry={() => void refetch()}
      />
    </>
  );
}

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
  const [running, setRunning] = useState<Action | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [preview, setPreview] = useState<BlockNode[] | null>(null);
  const { draft, change, isMounted, finish, discard } = useWriting<Draft>({
    storedAs,
    empty: emptyDraft(form),
    held: running !== null || preview !== null,
    onHeldBack: () => {
      if (!running) setPreview(null);
    },
  });
  // Unlike the state, it also stops a second press that comes before the next render.
  const busy = useRef(false);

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
      finish();
      if (isMounted()) {
        showPosted(queryClient, target, result);
      } else {
        const { posted, topicCreated } = getStrings().posting;
        snackbarMessage.set(target.kind === 'newTopic' ? topicCreated : posted);
      }
      return;
    }
    if (!isMounted()) {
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
  return (
    <>
      <Stack.Screen
        options={{
          title: preview ? strings.posting.preview : titleOf(target, strings),
          headerRight: () => (
            <>
              {form.preview && !preview ? (
                <HeaderAction
                  icon="eye-outline"
                  label={strings.posting.preview}
                  disabled={!editable}
                  loading={running === 'preview'}
                  onPress={() => void run('preview')}
                />
              ) : null}
              <HeaderAction
                icon="send"
                color={colors.primary}
                label={strings.posting.send}
                disabled={!editable}
                loading={running === 'post'}
                onPress={() => void run('post')}
              />
            </>
          ),
        }}
      />
      <TextEditor
        tools={form}
        label={strings.posting.message}
        value={draft.text}
        onChange={(text) => change({ text })}
        maxLength={form.message.maxLength}
        editable={editable}
        failure={failure && failureText(failure, strings)}
        hidden={preview !== null}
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
              style={[
                editorStyles.input,
                { color: colors.onSurface, borderColor: colors.outlineVariant },
                styles.quoteInput,
                { borderLeftColor: colors.primary },
              ]}
            />
          </View>
        ) : null}
      </TextEditor>
      {preview ? (
        <ScrollView
          testID="posting-preview"
          contentContainerStyle={[editorStyles.content, { paddingBottom: 16 + insets.bottom }]}
        >
          <BlockPathContext value="preview">
            <PostBody blocks={preview} />
          </BlockPathContext>
        </ScrollView>
      ) : null}
      {discard ? <DiscardDialog {...discard} /> : null}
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

const styles = StyleSheet.create({
  quote: { gap: 4 },
  quoteInput: { maxHeight: 120, borderLeftWidth: 4 },
});
