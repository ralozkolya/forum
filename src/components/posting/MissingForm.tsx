import { memberSession } from '@/api/memberSession';
import { useStrings } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import { ForumError } from '@/models/types';

import { EmptyState, ErrorState, InlineError, LoadingState } from '../states';

/** Whether the forum itself said why there is no form, such as that the topic is closed. */
const ANSWERS = ['no_permission', 'not_found', 'site_message'];
const isAnswer = (error: Error) => error instanceof ForumError && ANSWERS.includes(error.kind);

interface Props {
  error: Error | null;
  isFetching: boolean;
  failedMessage: string;
  onRetry: () => void;
}

/** Stands in for a form until the forum has given it. */
export function MissingForm({ error, isFetching, failedMessage, onRetry }: Props) {
  const strings = useStrings();
  const isMember = useStore(memberSession.store) !== null;
  if (!isMember) return <EmptyState message={strings.errors.no_permission} />;
  if (!error || isFetching) return <LoadingState />;
  return isAnswer(error) ? (
    <ErrorState error={error} onRetry={onRetry} />
  ) : (
    <InlineError message={failedMessage} error={error} onRetry={onRetry} />
  );
}
