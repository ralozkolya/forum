import { StyleSheet, View } from 'react-native';
import { FAB, Tooltip } from 'react-native-paper';

import { postingTarget } from '@/api/actionUrl';
import { memberSession } from '@/api/memberSession';
import { openCompose } from '@/lib/navigation';
import { useStore } from '@/lib/store';

const MARGIN = 16;
const HEIGHT = 56;
/** What a list needs below its last row, so that the button does not cover it. */
export const FAB_SPACE = HEIGHT + 2 * MARGIN;

/** The link if the forum gave this member one, or null when there is nothing to offer. */
export function usePostingLink(link: string | null): string | null {
  const isMember = useStore(memberSession.store) !== null;
  return isMember && link !== null && postingTarget(link) ? link : null;
}

interface Props {
  link: string;
  label: string;
  icon: string;
  /** The height of what else is at the bottom of the screen. */
  bottomInset: number;
}

export function PostingFab({ link, label, icon, bottomInset }: Props) {
  return (
    <View style={[styles.fab, { bottom: MARGIN + bottomInset }]}>
      <Tooltip title={label}>
        <FAB icon={icon} accessibilityLabel={label} onPress={() => openCompose(link)} />
      </Tooltip>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', right: MARGIN },
});
