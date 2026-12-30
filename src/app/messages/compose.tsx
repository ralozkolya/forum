import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { HelperText, TextInput, useTheme } from 'react-native-paper';

import { messageTarget, type MessageTarget } from '@/api/actionUrl';
import { memberSession } from '@/api/memberSession';
import {
  messageProblem,
  sendMessage,
  type MessageDraft,
  type SendResult,
} from '@/api/messages';
import { DiscardDialog } from '@/components/posting/DiscardDialog';
import { HeaderAction } from '@/components/posting/HeaderAction';
import { MissingForm } from '@/components/posting/MissingForm';
import { TextEditor } from '@/components/posting/TextEditor';
import { useFirstEmpty } from '@/hooks/useFirstEmpty';
import { useMessageForm } from '@/hooks/useMessages';
import { useWriting } from '@/hooks/useWriting';
import { messageDraftKey } from '@/lib/drafts';
import { getStrings, useStrings } from '@/lib/i18n';
import { reloadSentMessages } from '@/lib/messages';
import { openVerification } from '@/lib/navigation';
import { snackbarMessage, useStore } from '@/lib/store';
import type { Strings } from '@/lib/strings';
import type { MessageForm } from '@/models/types';

const titleOf = (target: MessageTarget | null, { messages, posting }: Strings) =>
  target?.kind === 'reply' ? posting.reply : messages.newMessage;

export default function ComposeMessageScreen() {
  const strings = useStrings();
  const { link = '' } = useLocalSearchParams<{ link: string }>();
  const target = messageTarget(link);
  const member = useStore(memberSession.store);
  const { data: form, error, isFetching, refetch } = useMessageForm(link);
  const title = titleOf(target, strings);

  if (member && target && form) {
    const key = messageDraftKey(member.id, target);
    return <Editor key={key} title={title} form={form} storedAs={key} />;
  }
  return (
    <>
      <Stack.Screen options={{ title }} />
      <MissingForm
        error={error}
        isFetching={isFetching}
        failedMessage={strings.messages.formFailed}
        onRetry={() => void refetch()}
      />
    </>
  );
}

type Failure =
  | { kind: NonNullable<ReturnType<typeof messageProblem>> }
  | Exclude<SendResult, { kind: 'sent' }>;

const emptyDraft = ({ recipient, subject, message }: MessageForm): MessageDraft => ({
  recipient: recipient.value,
  subject: subject.value,
  text: message.value,
});

interface EditorProps {
  title: string;
  form: MessageForm;
  /** The key of the unsent text. */
  storedAs: string;
}

function Editor({ title, form, storedAs }: EditorProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const { draft, change, isMounted, finish, discard } = useWriting<MessageDraft>({
    storedAs,
    empty: emptyDraft(form),
    held: sending,
  });
  const focused = useFirstEmpty({
    recipient: draft.recipient,
    subject: draft.subject,
    text: draft.text,
  });
  // Unlike the state, it also stops a second press that comes before the next render.
  const busy = useRef(false);

  const send = async () => {
    if (busy.current) return;
    const problem = messageProblem(draft);
    if (problem) {
      setFailure({ kind: problem });
      return;
    }
    busy.current = true;
    Keyboard.dismiss();
    setSending(true);
    setFailure(null);
    const result = await sendMessage({ form, draft });
    const { sentNotice, unsure, failed } = getStrings().messages;
    if (result.kind === 'sent') {
      finish();
      if (isMounted()) router.back();
      reloadSentMessages(queryClient);
      snackbarMessage.set(sentNotice);
      return;
    }
    if (!isMounted()) {
      snackbarMessage.set(result.kind === 'unsure' ? unsure : failed);
      return;
    }
    busy.current = false;
    setSending(false);
    setFailure(result);
    // After the check the member decides whether to press the button again.
    if (result.kind === 'blocked' && !result.afterVerification) openVerification(result.url);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <HeaderAction
              icon="send"
              color={colors.primary}
              label={strings.moderation.send}
              disabled={sending}
              loading={sending}
              onPress={() => void send()}
            />
          ),
        }}
      />
      <TextEditor
        tools={form}
        label={strings.messages.text}
        value={draft.text}
        onChange={(text) => change({ text })}
        maxLength={form.message.maxLength}
        editable={!sending}
        autoFocus={focused === 'text'}
        failure={failure && failureText(failure, strings)}
      >
        <View>
          <TextInput
            mode="outlined"
            dense
            testID="message-recipient"
            autoFocus={focused === 'recipient'}
            label={strings.messages.recipient}
            autoCapitalize="none"
            autoCorrect={false}
            value={draft.recipient}
            onChangeText={(recipient) => change({ recipient })}
            maxLength={form.recipient.maxLength ?? undefined}
            editable={!sending}
          />
          <HelperText type="info">{strings.messages.recipientHint}</HelperText>
        </View>
        <TextInput
          mode="outlined"
          dense
          testID="message-subject"
          autoFocus={focused === 'subject'}
          label={strings.messages.subject}
          value={draft.subject}
          onChangeText={(subject) => change({ subject })}
          maxLength={form.subject.maxLength ?? undefined}
          editable={!sending}
        />
      </TextEditor>
      {discard ? <DiscardDialog {...discard} /> : null}
    </>
  );
}

function failureText(failure: Failure, { messages, posting, stillBlocked }: Strings): string {
  switch (failure.kind) {
    case 'recipientNeeded':
    case 'subjectNeeded':
    case 'unsure':
      return messages[failure.kind];
    case 'empty':
      return posting.empty;
    case 'refused':
      return failure.message ? `${messages.failed}\n${failure.message}` : messages.failed;
    case 'blocked':
      return failure.afterVerification ? stillBlocked : messages.failed;
    case 'failed':
      return messages.failed;
  }
}
