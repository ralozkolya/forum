import { Image } from 'expo-image';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Button, Dialog, Portal, ProgressBar, Text, TouchableRipple } from 'react-native-paper';

import { useEmoticons } from '@/hooks/useEmoticons';
import { usePicture } from '@/hooks/usePicture';
import { useStrings } from '@/lib/i18n';
import { openVerification } from '@/lib/navigation';
import { ForumError, type Emoticon, type PostingForm } from '@/models/types';

const MAX_WINDOW_SHARE = 0.5;
const CELL = 56;
// Between the window's edges and the grid: the dialog's margins and the padding below.
const SIDE_SPACE = 2 * 26 + 2 * 8;

const rowLayout = (_: unknown, index: number) => ({
  length: CELL,
  offset: CELL * index,
  index,
});

interface Props {
  form: Pick<PostingForm, 'emoticons' | 'emoticonsUrl'>;
  onDismiss: () => void;
  onChoose: (code: string) => void;
}

export function EmoticonDialog({ form, onDismiss, onChoose }: Props) {
  const strings = useStrings();
  const { width, height } = useWindowDimensions();
  const { emoticons, error, isFetching, refetch } = useEmoticons(form);
  const columns = Math.max(1, Math.floor((width - SIDE_SPACE) / CELL));
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>{strings.posting.emoticons}</Dialog.Title>
        <Dialog.ScrollArea style={styles.area}>
          {isFetching ? <ProgressBar indeterminate /> : null}
          <FlatList
            testID="emoticons"
            // A list cannot change its number of columns.
            key={columns}
            numColumns={columns}
            style={{ maxHeight: height * MAX_WINDOW_SHARE }}
            contentContainerStyle={{ width: columns * CELL, alignSelf: 'center' }}
            data={emoticons}
            keyExtractor={({ code }) => code}
            getItemLayout={rowLayout}
            // Most of them are animated, so only those near the window are kept.
            initialNumToRender={Math.ceil((height * MAX_WINDOW_SHARE) / CELL)}
            windowSize={3}
            renderItem={({ item }) => <EmoticonCell emoticon={item} onChoose={onChoose} />}
          />
          {error && !isFetching ? (
            <LoadFailure error={error} onRetry={refetch} onLeave={onDismiss} />
          ) : null}
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{strings.close}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

interface CellProps {
  emoticon: Emoticon;
  onChoose: (code: string) => void;
}

function EmoticonCell({ emoticon: { code, url }, onChoose }: CellProps) {
  const { source, onError } = usePicture(url);
  return (
    <TouchableRipple
      accessibilityRole="button"
      accessibilityLabel={code}
      style={styles.cell}
      onPress={() => onChoose(code)}
    >
      <Image source={source} style={styles.image} contentFit="contain" onError={onError} />
    </TouchableRipple>
  );
}

interface FailureProps {
  error: Error;
  onRetry: () => void;
  /** The browser check opens below the dialog, so the dialog has to go. */
  onLeave: () => void;
}

function LoadFailure({ error, onRetry, onLeave }: FailureProps) {
  const strings = useStrings();
  const kind = error instanceof ForumError ? error.kind : null;
  const verify = () => {
    onLeave();
    openVerification(null);
  };
  return (
    <View style={styles.failure}>
      <Text variant="bodySmall" style={styles.failureText}>
        {kind ? strings.errors[kind] : strings.unknownError}
      </Text>
      {kind === 'blocked' ? (
        <Button compact onPress={verify}>
          {strings.verify.action}
        </Button>
      ) : null}
      <Button compact onPress={onRetry}>
        {strings.retry}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { paddingHorizontal: 8 },
  cell: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
  image: { width: 40, height: 40 },
  failure: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  failureText: { flex: 1 },
});
