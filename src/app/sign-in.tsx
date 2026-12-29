import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type TextInputInstance } from 'react-native';
import { Button, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FORGOT_PASSWORD_URL, REGISTER_URL, type Credentials } from '@/api/auth';
import { browserSession } from '@/api/session';
import { useLaidOutOnWindow } from '@/hooks/useLaidOutOnWindow';
import { signInAndReload } from '@/lib/auth';
import { useStrings } from '@/lib/i18n';
import { openInBrowser, openVerification } from '@/lib/navigation';

type Failure = 'wrongCredentials' | 'failed' | 'stillBlocked';

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function SignInScreen() {
  const strings = useStrings();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const fieldsShown = useLaidOutOnWindow();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passwordShown, setPasswordShown] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const passwordInput = useRef<TextInputInstance>(null);
  const request = useRef<AbortController | null>(null);
  const afterCheck = useRef<(() => void) | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  useFocusEffect(
    useCallback(() => {
      const resume = afterCheck.current;
      afterCheck.current = null;
      resume?.();
    }, []),
  );

  const finish = (reason: Failure | null) => {
    setPassword('');
    setPasswordShown(false);
    setSubmitting(false);
    setFailure(reason);
  };

  const attempt = async (credentials: Credentials) => {
    const controller = new AbortController();
    request.current = controller;
    const result = await signInAndReload(queryClient, credentials, controller.signal);
    if (controller.signal.aborted) return;
    if (result.kind === 'signedIn') {
      // Closing drops the password with the screen. Emptying the field first would leave Android's
      // password manager nothing to save.
      close();
    } else if (result.kind !== 'blocked') {
      finish(result.kind);
    } else if (result.afterVerification) {
      finish('stillBlocked');
    } else {
      const checkedBefore = browserSession.verifiedAt();
      afterCheck.current = () => {
        if (browserSession.verifiedAt() === checkedBefore) finish(null);
        else void attempt(credentials);
      };
      openVerification(result.url);
    }
  };

  const canSubmit = username.trim() !== '' && password !== '' && !submitting;
  const submit = () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setFailure(null);
    void attempt({ username: username.trim(), password });
  };

  const message =
    failure === null
      ? null
      : failure === 'stillBlocked'
        ? strings.stillBlocked
        : strings.auth[failure];

  return (
    <>
      <Stack.Screen options={{ title: strings.auth.signIn }} />
      {fieldsShown ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: 16 + insets.bottom }]}
        >
          <TextInput
            mode="outlined"
            testID="sign-in-username"
            label={strings.auth.username}
            value={username}
            onChangeText={setUsername}
            editable={!submitting}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="username"
            textContentType="username"
            importantForAutofill="yes"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordInput.current?.focus()}
          />
          <TextInput
            ref={passwordInput}
            mode="outlined"
            testID="sign-in-password"
            label={strings.auth.password}
            value={password}
            onChangeText={setPassword}
            editable={!submitting}
            secureTextEntry={!passwordShown}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="current-password"
            textContentType="password"
            importantForAutofill="yes"
            returnKeyType="done"
            onSubmitEditing={submit}
            right={
              <TextInput.Icon
                icon={passwordShown ? 'eye-off' : 'eye'}
                accessibilityLabel={
                  passwordShown ? strings.auth.hidePassword : strings.auth.showPassword
                }
                forceTextInputFocus={false}
                onPress={() => setPasswordShown(!passwordShown)}
              />
            }
          />
          {message ? (
            <Text
              variant="bodyMedium"
              accessibilityLiveRegion="polite"
              style={{ color: colors.error }}
            >
              {message}
            </Text>
          ) : null}
          <Button mode="contained" disabled={!canSubmit} loading={submitting} onPress={submit}>
            {strings.auth.signIn}
          </Button>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            {strings.auth.note}
          </Text>
          <View style={styles.links}>
            <Button icon="open-in-new" onPress={() => void openInBrowser(FORGOT_PASSWORD_URL)}>
              {strings.auth.forgotPassword}
            </Button>
            <Button icon="open-in-new" onPress={() => void openInBrowser(REGISTER_URL)}>
              {strings.auth.register}
            </Button>
          </View>
        </ScrollView>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
});
