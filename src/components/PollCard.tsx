import { use, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Dialog, Portal, RadioButton, Text, useTheme } from 'react-native-paper';

import { memberSession } from '@/api/memberSession';
import { PollVotingContext, type PollVoting } from '@/hooks/usePollVoting';
import { formatCompactNumber } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import { openSignIn } from '@/lib/navigation';
import { useStore } from '@/lib/store';
import type { Strings } from '@/lib/strings';
import type { Poll, PollOption } from '@/models/types';

const totalOf = ({ totalVotes, options }: Poll) =>
  totalVotes ?? options.reduce((sum, { votes }) => sum + (votes ?? 0), 0);

interface Result {
  share: number;
  label: string;
}

function resultOf(option: PollOption | undefined, total: number, strings: Strings): Result | null {
  if (!option || option.votes === null) return null;
  const { votes, percent } = option;
  const share = Math.min(100, Math.max(0, percent ?? (total ? (votes / total) * 100 : 0)));
  const count = strings.topic.votes(formatCompactNumber(votes), votes);
  return { share, label: `${count} · ${Math.round(share)}%` };
}

export function PollCard({ poll }: { poll: Poll }) {
  const strings = useStrings();
  const voting = use(PollVotingContext);
  const isGuest = useStore(memberSession.store) === null;
  const canVote = voting !== null && poll.voteForm !== null;
  const shown = canVote && voting.preview ? voting.preview : poll;
  const total = totalOf(shown);
  const results = poll.options.map((_, index) => resultOf(shown.options[index], total, strings));
  return (
    <Card mode="outlined" style={styles.card}>
      <Card.Content style={styles.content}>
        <Text variant="titleMedium">{poll.question}</Text>
        {canVote ? (
          <View style={[styles.choices, voting.preview && styles.choicesWithResults]}>
            {poll.options.map((option, index) => (
              <Choice
                key={index}
                option={option}
                result={results[index]}
                index={index}
                voting={voting}
              />
            ))}
          </View>
        ) : (
          poll.options.map(({ text }, index) => (
            <Outcome key={index} text={text} result={results[index]} index={index} />
          ))
        )}
        {results.some((result) => result !== null) ? (
          <Note text={strings.topic.totalVotes(formatCompactNumber(total))} />
        ) : null}
        {canVote ? (
          <VoteActions voting={voting} hasNullVote={poll.voteForm?.nullVote != null} />
        ) : null}
        {isGuest && !canVote ? (
          <Button style={styles.button} onPress={openSignIn}>
            {strings.topic.signInToVote}
          </Button>
        ) : null}
      </Card.Content>
    </Card>
  );
}

interface OutcomeProps {
  text: string;
  result: Result | null;
  index: number;
}

function Outcome({ text, result, index }: OutcomeProps) {
  return (
    <View style={styles.option}>
      <View style={styles.optionText}>
        <Text variant="bodyMedium" style={styles.flex}>
          {text}
        </Text>
        {result ? <Note text={result.label} /> : null}
      </View>
      {result ? <Bar share={result.share} index={index} /> : null}
    </View>
  );
}

interface ChoiceProps {
  option: PollOption;
  result: Result | null;
  index: number;
  voting: PollVoting;
}

function Choice({ option: { text, value }, result, index, voting }: ChoiceProps) {
  if (value === null) return null;
  return (
    <View>
      <RadioButton.Item
        mode="android"
        position="leading"
        value={String(value)}
        label={text}
        labelVariant="bodyMedium"
        labelStyle={styles.choiceLabel}
        style={styles.choice}
        status={voting.choice === value ? 'checked' : 'unchecked'}
        disabled={voting.sending !== null}
        onPress={() => voting.choose(value)}
      />
      {result ? (
        <View style={styles.choiceResult}>
          <Note text={result.label} />
          <Bar share={result.share} index={index} />
        </View>
      ) : null}
    </View>
  );
}

interface VoteActionsProps {
  voting: PollVoting;
  hasNullVote: boolean;
}

function VoteActions({ voting, hasNullVote }: VoteActionsProps) {
  const strings = useStrings();
  const { choice, failure, previewFailed, previews, sending, submit } = voting;
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      {previews ? null : <Note text={strings.topic.resultsAfterVoting} />}
      {previewFailed ? <Problem text={strings.topic.resultsFailed} /> : null}
      {failure ? (
        <Problem text={failure === 'stillBlocked' ? strings.stillBlocked : strings.topic[failure]} />
      ) : null}
      <View style={styles.actions}>
        <Button
          mode="contained"
          disabled={choice === null || sending !== null}
          loading={typeof sending === 'number'}
          onPress={() => {
            if (choice !== null) submit(choice);
          }}
        >
          {strings.topic.vote}
        </Button>
        {hasNullVote ? (
          <Button
            disabled={sending !== null}
            loading={sending === 'nullVote'}
            onPress={() => setConfirming(true)}
          >
            {strings.topic.nullVote}
          </Button>
        ) : null}
      </View>
      {confirming ? (
        <NullVoteDialog
          onDismiss={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            submit('nullVote');
          }}
        />
      ) : null}
    </>
  );
}

interface NullVoteDialogProps {
  onDismiss: () => void;
  onConfirm: () => void;
}

function NullVoteDialog({ onDismiss, onConfirm }: NullVoteDialogProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>{strings.topic.nullVoteConfirmTitle}</Dialog.Title>
        <Dialog.Content>
          <Text variant="bodyMedium">{strings.topic.nullVoteConfirmBody}</Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{strings.cancel}</Button>
          <Button textColor={colors.error} onPress={onConfirm}>
            {strings.topic.nullVoteConfirm}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

function Bar({ share, index }: { share: number; index: number }) {
  const { colors, roundness } = useTheme();
  return (
    <View
      style={[styles.track, { backgroundColor: colors.surfaceVariant, borderRadius: roundness }]}
    >
      <View
        testID={`poll-bar-${index}`}
        style={{ width: `${share}%`, height: 8, backgroundColor: colors.primary }}
      />
    </View>
  );
}

function Note({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text variant="labelMedium" style={{ color: colors.onSurfaceVariant }}>
      {text}
    </Text>
  );
}

function Problem({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text variant="bodyMedium" accessibilityLiveRegion="polite" style={{ color: colors.error }}>
      {text}
    </Text>
  );
}

// The radio button's own circle and the space it keeps on every side.
const RADIO_SIZE = 20;
const RADIO_MARGIN = 8;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { marginHorizontal: 8, marginTop: 8 },
  content: { gap: 12 },
  option: { gap: 4 },
  optionText: { flexDirection: 'row', gap: 12, alignItems: 'flex-end' },
  // Puts the circles, not the space around them, in line with the question.
  choices: { marginLeft: -RADIO_MARGIN },
  choicesWithResults: { gap: 6 },
  // With the radio button, 40 high.
  choice: { paddingHorizontal: 0, paddingVertical: 2 },
  choiceResult: { gap: 2, marginLeft: RADIO_SIZE + 2 * RADIO_MARGIN },
  choiceLabel: { textAlign: 'left' },
  track: { height: 8, overflow: 'hidden' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { alignSelf: 'flex-start' },
});
