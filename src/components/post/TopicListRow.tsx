import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { topicUrl } from '@/api';
import type { BlockNode, Poll, Post, TopicInfo, TopicPage } from '@/models/types';

import { BlockPathContext } from '../body/bodyContext';
import { Block } from '../body/PostBody';
import { PollCard } from '../PollCard';
import { cardStyles } from './cardStyles';
import { HiddenPost } from './HiddenPost';
import { PostFooter } from './PostFooter';
import { PostHeader } from './PostHeader';

export type TopicListItem =
  | { type: 'intro'; key: string; topic: TopicInfo }
  | { type: 'poll'; key: string; poll: Poll }
  | { type: 'hidden'; key: string; memberId: number }
  | { type: 'header'; key: string; post: Post; url: string }
  | { type: 'block'; key: string; block: BlockNode }
  | { type: 'footer'; key: string; post: Post };

// Each body block is its own row so that a post with dozens of images is virtualised too.
export function buildTopicItems(
  { topic, poll, posts, pagination }: TopicPage,
  revealedMembers: number[] = [],
): TopicListItem[] {
  const items: TopicListItem[] = [];
  if (pagination.offset === 0) items.push({ type: 'intro', key: 'intro', topic });
  if (poll) items.push({ type: 'poll', key: 'poll', poll });
  for (const post of posts) {
    const memberId = post.author.id;
    if (post.ignored && memberId !== null && !revealedMembers.includes(memberId)) {
      items.push({ type: 'hidden', key: `${post.id}-hidden`, memberId });
      continue;
    }
    const url = `${topicUrl(topic.id, pagination.offset)}#entry${post.id}`;
    items.push({ type: 'header', key: `${post.id}-header`, post, url });
    post.body.forEach((block, index) =>
      items.push({ type: 'block', key: `${post.id}-${index}`, block }),
    );
    items.push({ type: 'footer', key: `${post.id}-footer`, post });
  }
  return items;
}

export const TopicListRow = memo(function TopicListRow({ item }: { item: TopicListItem }) {
  return <BlockPathContext value={item.key}>{renderRow(item)}</BlockPathContext>;
});

function renderRow(item: TopicListItem) {
  switch (item.type) {
    case 'intro':
      return <TopicIntro topic={item.topic} />;
    case 'poll':
      return <PollCard poll={item.poll} />;
    case 'hidden':
      return <HiddenPost memberId={item.memberId} />;
    case 'header':
      return <PostHeader post={item.post} url={item.url} />;
    case 'block':
      return <PostBlock block={item.block} />;
    case 'footer':
      return <PostFooter post={item.post} />;
  }
}

function PostBlock({ block }: { block: BlockNode }) {
  const { colors } = useTheme();
  return (
    <View style={[cardStyles.middle, { backgroundColor: colors.elevation.level1 }]}>
      <Block block={block} />
    </View>
  );
}

function TopicIntro({ topic }: { topic: TopicInfo }) {
  const { colors } = useTheme();
  return (
    <View style={styles.intro}>
      <Text variant="titleLarge">{topic.title}</Text>
      {topic.description ? (
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          {topic.description}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, gap: 4 },
});
