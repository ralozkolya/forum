import { useState } from 'react';
import { Keyboard, ScrollView, View } from 'react-native';
import { IconButton } from 'react-native-paper';

import {
  addEmbed,
  addEmoticon,
  addImage,
  addLink,
  addList,
  addTag,
  addYoutube,
  type EmbedTag,
  type SimpleTag,
  type TextEdit,
  type TextSelection,
} from '@/lib/bbcode';
import { formatFileSize } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import type { Strings } from '@/lib/strings';
import type { PostingForm } from '@/models/types';

import { AddressDialog } from './AddressDialog';
import { ButtonHint, useButtonHint } from './ButtonHint';
import { EmoticonDialog } from './EmoticonDialog';

export type Edit = (text: string, selection: TextSelection) => TextEdit;
type AddressEdit = (text: string, selection: TextSelection, address: string) => TextEdit;

interface Tool {
  /** As `PostingForm.tags` names the forum's button. */
  tag: string;
  icon: string;
  label: string;
  edit?: Edit;
  /** For what needs an address, which is asked for under this label. */
  address?: { label: string; example?: string; edit: AddressEdit };
}

// From the forum's own hints.
const FACEBOOK_EXAMPLE = 'https://www.facebook.com/xxxx/videos/xxxx';
const TWEET_EXAMPLE = 'https://twitter.com/name/status/123456789';
const TIKTOK_EXAMPLE = 'https://www.tiktok.com/@XXX/video/123456789';

function toolsFor({ posting, body }: Strings): Tool[] {
  const simple = (tag: SimpleTag, icon: string, label: string): Tool => ({
    tag,
    icon,
    label,
    edit: (text, selection) => addTag(text, selection, tag),
  });
  const embed = (tag: EmbedTag, icon: string, label: string, example: string): Tool => ({
    tag: tag.toUpperCase(),
    icon,
    label,
    address: {
      label: posting.linkAddress,
      example,
      edit: (text, selection, address) => addEmbed(text, selection, tag, address),
    },
  });
  return [
    simple('B', 'format-bold', posting.bold),
    simple('I', 'format-italic', posting.italic),
    simple('U', 'format-underline', posting.underline),
    simple('QUOTE', 'format-quote-close', posting.quoteTag),
    {
      tag: 'URL',
      icon: 'link-variant',
      label: posting.link,
      address: { label: posting.linkAddress, edit: addLink },
    },
    {
      tag: 'IMAGE',
      icon: 'image-outline',
      label: posting.image,
      address: { label: posting.imageAddress, edit: addImage },
    },
    {
      tag: 'YOUTUBE',
      icon: 'youtube',
      label: 'YouTube',
      address: { label: posting.linkAddress, edit: addYoutube },
    },
    embed('FBV2', 'facebook', posting.facebookVideo, FACEBOOK_EXAMPLE),
    embed('twitter', 'twitter', posting.tweet, TWEET_EXAMPLE),
    embed('tiktok', 'music-note', posting.tiktokVideo, TIKTOK_EXAMPLE),
    { tag: 'LIST', icon: 'format-list-bulleted', label: posting.list, edit: addList },
    simple('CODE', 'code-tags', posting.code),
    simple('SPOILER', 'eye-off-outline', body.spoiler),
    simple('OFFTOPIC', 'message-off-outline', posting.offtopic),
  ];
}

/** Only for a form that takes a file. */
export interface AttachButton {
  maxBytes: number;
  onPress: () => void;
}

interface Props {
  form: Pick<PostingForm, 'tags' | 'emoticons' | 'emoticonsUrl'>;
  disabled: boolean;
  onEdit: (edit: Edit) => void;
  attach?: AttachButton;
}

export function FormatToolbar({ form, disabled, onEdit, attach }: Props) {
  const strings = useStrings();
  const [open, setOpen] = useState<Tool | 'emoticons' | null>(null);
  const { hint, hide, hintProps } = useButtonHint();
  const tools = toolsFor(strings).filter(({ tag }) => form.tags.includes(tag));

  const finish = (edit: Edit) => {
    setOpen(null);
    onEdit(edit);
  };

  const address = open !== null && open !== 'emoticons' ? open.address : undefined;
  return (
    <View>
      <ScrollView
        horizontal
        testID="format-toolbar"
        // A tap on a button must not close the keyboard.
        keyboardShouldPersistTaps="always"
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={hide}
      >
        {form.emoticons.length > 0 ? (
          <IconButton
            {...hintProps(strings.posting.emoticons)}
            icon="emoticon-outline"
            accessibilityLabel={strings.posting.emoticons}
            disabled={disabled}
            onPress={() => {
              Keyboard.dismiss();
              setOpen('emoticons');
            }}
          />
        ) : null}
        {attach ? (
          <IconButton
            {...hintProps(strings.posting.attach)}
            icon="paperclip"
            accessibilityLabel={strings.posting.attach}
            accessibilityHint={strings.posting.attachmentLimit(
              formatFileSize(attach.maxBytes, strings),
            )}
            disabled={disabled}
            onPress={attach.onPress}
          />
        ) : null}
        {tools.map((tool) => (
          <IconButton
            key={tool.tag}
            {...hintProps(tool.label)}
            icon={tool.icon}
            accessibilityLabel={tool.label}
            disabled={disabled}
            onPress={() => (tool.edit ? onEdit(tool.edit) : setOpen(tool))}
          />
        ))}
      </ScrollView>
      {hint ? <ButtonHint hint={hint} /> : null}
      {open === 'emoticons' ? (
        <EmoticonDialog
          form={form}
          onDismiss={() => setOpen(null)}
          onChoose={(code) => finish((text, selection) => addEmoticon(text, selection, code))}
        />
      ) : open && address ? (
        <AddressDialog
          title={open.label}
          label={address.label}
          example={address.example}
          onDismiss={() => setOpen(null)}
          onInsert={(value) => finish((text, selection) => address.edit(text, selection, value))}
        />
      ) : null}
    </View>
  );
}
