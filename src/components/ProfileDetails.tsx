import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';
import { Divider, Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { useDateFormat } from '@/hooks/useDateFormat';
import {
  formatCalendarDate,
  formatDateTime,
  formatFullNumber,
  formatRelativeTime,
  type DateFormat,
} from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import { memberCaption } from '@/lib/memberCaption';
import { openForum, openInBrowser } from '@/lib/navigation';
import type { Strings } from '@/lib/strings';
import type {
  Profile,
  ProfileActivity,
  ProfileContact,
  ProfileInformation,
} from '@/models/types';

import { BodyStyleContext } from './body/bodyContext';
import { PostBody } from './body/PostBody';
import { LastPostsButton } from './LastPostsButton';
import { MemberAvatar } from './MemberAvatar';
import { SIGNATURE_FONT_SIZE } from './post/PostFooter';
import { SectionHeader } from './SectionHeader';

const AVATAR_SIZE = 80;

interface Row {
  label: string;
  // null hides the row.
  value: string | null;
  detail?: string | null;
  link?: { icon: string; onPress: () => void };
}

function activityRows(activity: ProfileActivity, isOwn: boolean, format: DateFormat): Row[] {
  const { strings, relativeTimes } = format;
  const { postCount, postsPerDay, joined, lastPostAt, mostActiveIn, online, warnLevel } = activity;
  const formatTime = relativeTimes ? formatRelativeTime : formatDateTime;
  const forumPosts = mostActiveIn?.postCount ?? null;
  return [
    {
      label: strings.profile.posts,
      value: postCount === null ? null : formatFullNumber(postCount, strings),
    },
    {
      label: strings.profile.postsPerDay,
      value: postsPerDay === null ? null : formatFullNumber(postsPerDay, strings),
    },
    {
      label: strings.profile.joined,
      value: joined === null ? null : formatCalendarDate(joined, strings),
    },
    {
      label: strings.profile.lastPost,
      value: lastPostAt === null ? null : formatTime(lastPostAt, format),
    },
    {
      label: strings.profile.mostActiveIn,
      value: mostActiveIn?.forum.name ?? null,
      detail:
        forumPosts === null
          ? null
          : strings.home.posts(formatFullNumber(forumPosts, strings), forumPosts),
      link: mostActiveIn
        ? {
            icon: 'chevron-right',
            onPress: () => openForum(mostActiveIn.forum.id, mostActiveIn.forum.name),
          }
        : undefined,
    },
    {
      label: strings.profile.status,
      value: online === null ? null : online ? strings.profile.online : strings.profile.offline,
    },
    {
      label: strings.profile.warnLevel,
      value: isOwn && warnLevel !== null ? `${warnLevel}%` : null,
    },
  ];
}

function genderText(gender: string | null, { profile }: Strings): string | null {
  if (gender === 'მამრობითი') return profile.male;
  if (gender === 'მდედრობითი') return profile.female;
  return gender;
}

function informationRows(information: ProfileInformation, strings: Strings): Row[] {
  const { website, birthday, location, interests, gender } = information;
  return [
    {
      label: strings.profile.website,
      value: website,
      link: website
        ? { icon: 'open-in-new', onPress: () => void openInBrowser(website) }
        : undefined,
    },
    {
      label: strings.profile.birthday,
      value: birthday === null ? null : formatCalendarDate(birthday, strings),
    },
    { label: strings.profile.location, value: location },
    { label: strings.profile.interests, value: interests },
    { label: strings.profile.gender, value: genderText(gender, strings) },
  ];
}

const contactRows = ({ skype, icq, yahoo, msn }: ProfileContact): Row[] => [
  { label: 'Skype', value: skype },
  { label: 'ICQ', value: icq },
  { label: 'Yahoo', value: yahoo },
  { label: 'MSN', value: msn },
];

interface Props {
  profile: Profile;
  /** Whether it is the profile of the member who is signed in. */
  isOwn: boolean;
}

export function ProfileDetails({ profile, isOwn }: Props) {
  const strings = useStrings();
  const format = useDateFormat();
  const { colors } = useTheme();
  const { name, avatarUrl, activity, information, contact, signature, postsSearchUrl } = profile;
  const caption = memberCaption(profile);
  return (
    <>
      <View style={styles.header}>
        {/* A new picture gets another chance after a failed one. */}
        <MemberAvatar key={avatarUrl} url={avatarUrl} size={AVATAR_SIZE} />
        <View style={styles.flex}>
          <Text variant="headlineSmall">{name}</Text>
          {caption ? (
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
              {caption}
            </Text>
          ) : null}
        </View>
      </View>
      {postsSearchUrl ? (
        <View style={styles.actions}>
          <LastPostsButton link={postsSearchUrl} memberName={name} />
        </View>
      ) : null}
      <Section title={strings.profile.activity} rows={activityRows(activity, isOwn, format)} />
      <Section title={strings.profile.information} rows={informationRows(information, strings)} />
      <Section title={strings.profile.contact} rows={contactRows(contact)} />
      {signature ? (
        <>
          <SectionHeader title={strings.profile.signature} />
          <View style={styles.row}>
            <BodyStyleContext
              value={{ fontSize: SIGNATURE_FONT_SIZE, color: colors.onSurfaceVariant }}
            >
              <PostBody blocks={signature} />
            </BodyStyleContext>
          </View>
        </>
      ) : null}
    </>
  );
}

function Section({ title, rows }: { title: string; rows: Row[] }) {
  const shown = rows.filter(({ value }) => value !== null);
  if (shown.length === 0) return null;
  return (
    <>
      <SectionHeader title={title} />
      {shown.map((row, index) => (
        <Fragment key={row.label}>
          {index > 0 ? <Divider /> : null}
          <ProfileRow row={row} />
        </Fragment>
      ))}
    </>
  );
}

function ProfileRow({ row: { label, value, detail, link } }: { row: Row }) {
  const { colors } = useTheme();
  const secondary = { color: colors.onSurfaceVariant };
  const content = (
    <View style={[styles.row, styles.line]}>
      <View style={styles.flex}>
        <Text variant="labelMedium" style={secondary}>
          {label}
        </Text>
        <Text variant="bodyLarge" style={link ? { color: colors.primary } : undefined}>
          {value}
        </Text>
        {detail ? (
          <Text variant="bodySmall" style={secondary}>
            {detail}
          </Text>
        ) : null}
      </View>
      {link ? <Icon source={link.icon} size={20} color={colors.onSurfaceVariant} /> : null}
    </View>
  );
  return link ? (
    <TouchableRipple accessibilityRole="button" onPress={link.onPress}>
      {content}
    </TouchableRipple>
  ) : (
    content
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  row: { paddingHorizontal: 16, paddingVertical: 10 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 16 },
});
