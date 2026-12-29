import { useRef, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TextInput as NativeTextInput,
  View,
  type HostInstance,
  type TextInputInstance,
} from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import type { TextSelection } from '@/lib/bbcode';
import type { EditorTools } from '@/models/types';

import { FormatToolbar, type Edit } from './FormatToolbar';

interface Props {
  tools: EditorTools;
  label: string;
  value: string;
  onChange: (text: string) => void;
  maxLength: number | null;
  editable: boolean;
  /** Why the text was not sent. */
  failure: string | null;
  /** Keeps everything as it is while something else is on the screen. */
  hidden?: boolean;
  /** What stands above the text. */
  children: ReactNode;
}

/** A form that fills the screen: a long text with the forum's formatting below it. */
export function TextEditor({
  tools,
  label,
  value,
  onChange,
  maxLength,
  editable,
  failure,
  hidden,
  children,
}: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  // Only for the render after a button changed the text: a selection that stays set would fight
  // the member's own typing.
  const [forced, setForced] = useState<TextSelection | undefined>(undefined);
  const selection = useRef<TextSelection>({ start: value.length, end: value.length });
  const input = useRef<TextInputInstance>(null);
  const screen = useRef<HostInstance>(null);
  const [top, setTop] = useState(0);

  const applyEdit = (edit: Edit) => {
    const result = edit(value, selection.current);
    selection.current = result.selection;
    onChange(result.text);
    setForced(result.selection);
    input.current?.focus();
  };

  return (
    <View
      ref={screen}
      style={[styles.fill, hidden && styles.hidden]}
      onLayout={() => screen.current?.measureInWindow((_x, y) => setTop(y || 0))}
    >
      <KeyboardAvoidingView style={styles.fill} behavior="padding" keyboardVerticalOffset={top}>
        <ScrollView
          style={styles.fill}
          contentContainerStyle={editorStyles.content}
          keyboardShouldPersistTaps="handled"
        >
          {children}
          <NativeTextInput
            ref={input}
            testID="posting-text"
            accessibilityLabel={label}
            placeholder={label}
            placeholderTextColor={colors.onSurfaceVariant}
            value={value}
            selection={forced}
            onChangeText={(text) => {
              setForced(undefined);
              onChange(text);
            }}
            onSelectionChange={({ nativeEvent }) => {
              selection.current = nativeEvent.selection;
              setForced(undefined);
            }}
            maxLength={maxLength ?? undefined}
            editable={editable}
            multiline
            textAlignVertical="top"
            style={[
              editorStyles.input,
              { color: colors.onSurface, borderColor: colors.outlineVariant },
              styles.text,
            ]}
          />
        </ScrollView>
        {failure ? (
          <Text
            variant="bodyMedium"
            accessibilityLiveRegion="polite"
            style={[styles.failure, { color: colors.error }]}
          >
            {failure}
          </Text>
        ) : null}
        <View
          style={{
            backgroundColor: colors.elevation.level2,
            paddingBottom: keyboardVisible ? 0 : insets.bottom,
          }}
        >
          <FormatToolbar form={tools} disabled={!editable} onEdit={applyEdit} />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

export const editorStyles = StyleSheet.create({
  content: { flexGrow: 1, padding: 16, gap: 12 },
  input: { borderWidth: 1, borderRadius: 4, padding: 12, fontSize: 16 },
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
  // Fills what is left of the screen and scrolls inside itself.
  text: { flex: 1, minHeight: 160 },
  failure: { paddingHorizontal: 16, paddingVertical: 8 },
});
