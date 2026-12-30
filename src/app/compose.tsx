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
import type { UploadedFile } from '@/api/formBody';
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
import { SwitchRow } from '@/components/ControlRow';
import { AttachmentRow } from '@/components/posting/AttachmentRow';
import { DiscardDialog } from '@/components/posting/DiscardDialog';
import { HeaderAction } from '@/components/posting/HeaderAction';
import { MissingForm } from '@/components/posting/MissingForm';
import { editorStyles, TextEditor } from '@/components/posting/TextEditor';
import { useFirstEmpty } from '@/hooks/useFirstEmpty';
import { usePostingForm } from '@/hooks/usePostingForm';
import { useSubscriptions } from '@/hooks/useSubscriptions';
import { useWriting } from '@/hooks/useWriting';
import { chooseAttachment } from '@/lib/attachment';
import { draftKey } from '@/lib/drafts';
import { formatFileSize } from '@/lib/format';
import { getStrings, useStrings } from '@/lib/i18n';
import { openVerification } from '@/lib/navigation';
import { postingTexts, showPosted } from '@/lib/posting';
import { snackbarMessage, useStore } from '@/lib/store';
import type { Strings } from '@/lib/strings';
import { reloadSubscriptions } from '@/lib/subscriptions';
import type { BlockNode, PostingForm } from '@/models/types';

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
  const { title, formFailed } = postingTexts(target, strings);
  return (
    <>
      <Stack.Screen options={{ title }} />
      <MissingForm
        error={error}
        isFetching={isFetching}
        failedMessage={formFailed}
        onRetry={() => void refetch()}
      />
    </>
  );
}

type Action = 'post' | 'preview';
type Problem = NonNullable<ReturnType<typeof draftProblem>>;
type Failure =
  | { kind: Problem | 'attachmentUnreadable' }
  | { kind: 'attachmentTooLarge'; maxBytes: number }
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
  const texts = postingTexts(target, strings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [running, setRunning] = useState<Action | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [file, setFile] = useState<UploadedFile | null>(null);
  const [wantsSubscription, setWantsSubscription] = useState(form.subscribe?.checked ?? false);
  // Only what is already loaded.
  const { data: subscriptions } = useSubscriptions(false);
  const canSubscribe =
    form.subscribe !== null &&
    (target.kind === 'newTopic' ||
      !subscriptions?.topics.some(({ id }) => id === target.topicId));
  const [choosing, setChoosing] = useState(false);
  const [preview, setPreview] = useState<BlockNode[] | null>(null);
  const { draft, change, isMounted, finish, discard } = useWriting<Draft>({
    storedAs,
    empty: emptyDraft(form),
    held: running !== null || preview !== null,
    hasMore: file !== null,
    onHeldBack: () => {
      if (!running) setPreview(null);
    },
  });
  const focused = useFirstEmpty({
    title: form.title && draft.title,
    description: form.description && draft.description,
    text: draft.text,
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
    const subscribe = canSubscribe && wantsSubscription;
    const posting = { link, form, draft, file, subscribe };
    const result = await (action === 'post' ? sendPost(posting) : fetchPreview(posting));
    if (result.kind === 'posted') {
      finish();
      setFile(null);
      if (subscribe) void reloadSubscriptions(queryClient);
      if (isMounted()) {
        showPosted(queryClient, target, result);
      } else {
        snackbarMessage.set(postingTexts(target, getStrings()).sent);
      }
      return;
    }
    // It may have gone through, and the topic below would go on showing what it had.
    if (result.kind === 'unsure' && 'topicId' in target) {
      void queryClient.invalidateQueries({ queryKey: ['topic', target.topicId] });
    }
    if (!isMounted()) {
      if (action === 'post') {
        const { failed, unsure } = postingTexts(target, getStrings());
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

  const attach = async (maxBytes: number) => {
    if (busy.current) return;
    busy.current = true;
    setChoosing(true);
    const choice = await chooseAttachment(maxBytes);
    if (!isMounted()) return;
    busy.current = false;
    setChoosing(false);
    if (choice.kind === 'cancelled') return;
    if (choice.kind !== 'chosen') {
      setFailure({ kind: choice.kind, maxBytes });
      return;
    }
    setFailure(null);
    setFile(choice.file);
    if (choice.shrunk) snackbarMessage.set(getStrings().posting.pictureShrunk);
  };

  const { attachment } = form;
  const editable = running === null && !choosing;
  return (
    <>
      <Stack.Screen
        options={{
          title: preview ? strings.posting.preview : texts.title,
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
                label={texts.send}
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
        failure={failure && failureText(failure, target, strings)}
        hidden={preview !== null}
        autoFocus={focused === 'text'}
        attach={
          attachment
            ? { maxBytes: attachment.maxBytes, onPress: () => void attach(attachment.maxBytes) }
            : undefined
        }
        footer={
          <>
            {file ? (
              <AttachmentRow file={file} disabled={!editable} onRemove={() => setFile(null)} />
            ) : null}
            {canSubscribe ? (
              <View style={styles.subscribe}>
                <SwitchRow
                  title={strings.posting.subscribeToTopic}
                  description={strings.posting.subscribeToTopicHint}
                  value={wantsSubscription}
                  disabled={!editable}
                  onChange={setWantsSubscription}
                />
              </View>
            ) : null}
          </>
        }
      >
        <Text variant="titleMedium" numberOfLines={2}>
          {form.subject}
        </Text>
        {form.title ? (
          <TextInput
            mode="outlined"
            dense
            testID="posting-title"
            autoFocus={focused === 'title'}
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
            autoFocus={focused === 'description'}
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
      {discard ? <DiscardDialog title={texts.discardTitle} {...discard} /> : null}
    </>
  );
}

function failureText(failure: Failure, target: PostingTarget, strings: Strings): string {
  const { posting } = strings;
  const { failed: notSent, unsure } = postingTexts(target, strings);
  switch (failure.kind) {
    case 'empty':
    case 'titleNeeded':
    case 'attachmentUnreadable':
      return posting[failure.kind];
    case 'attachmentTooLarge':
      return posting.attachmentTooLarge(formatFileSize(failure.maxBytes, strings));
    case 'unsure':
      return unsure;
    case 'flood':
      return posting.wait(failure.seconds);
    case 'blocked':
      if (failure.afterVerification) return strings.stillBlocked;
  }
  const failed = failure.action === 'post' ? notSent : posting.previewFailed;
  return failure.kind === 'refused' && failure.message ? `${failed}\n${failure.message}` : failed;
}

const styles = StyleSheet.create({
  // The row has the margins of a list of its own.
  subscribe: { marginHorizontal: -16 },
  quote: { gap: 4 },
  quoteInput: { maxHeight: 120, borderLeftWidth: 4 },
});
