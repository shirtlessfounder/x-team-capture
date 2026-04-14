import { fetchXJson } from './client.js';
import type { XApiResponse, XMedia, XTweet, XUser } from './types.js';

export type NormalizedTimelinePost = {
  xPostId: string;
  xUserId: string;
  xUsername: string;
  xName: string | null;
  postUrl: string;
  text: string | null;
  postedAt: Date;
  conversationId: string | null;
  isQuote: boolean;
  quotedPostId: string | null;
  media: Array<{
    mediaKey: string;
    previewImageUrl: string | null;
    type: string | null;
    url: string | null;
  }>;
  rawPayload: XTweet;
};

function normalizeText(value: string | undefined): string | null {
  const normalized = value?.replace(/\s+/g, ' ').trim();
  return normalized ? normalized : null;
}

export function getTweetText(tweet: XTweet): string | null {
  return normalizeText(tweet.note_tweet?.text ?? tweet.text);
}

export function isQuoteTweet(tweet: XTweet): boolean {
  return (tweet.referenced_tweets ?? []).some((reference) => reference.type === 'quoted');
}

export function getQuotedPostId(tweet: XTweet): string | null {
  return (
    (tweet.referenced_tweets ?? []).find((reference) => reference.type === 'quoted')?.id ?? null
  );
}

export function buildMediaMap(media: XMedia[] | undefined): Map<string, XMedia> {
  return new Map((media ?? []).map((item) => [item.media_key, item]));
}

export function normalizeTimelineTweet(
  tweet: XTweet,
  mediaByKey: Map<string, XMedia>,
  user: XUser,
): NormalizedTimelinePost {
  return {
    xPostId: tweet.id,
    xUserId: user.id,
    xUsername: user.username,
    xName: user.name ?? null,
    postUrl: `https://x.com/${user.username}/status/${tweet.id}`,
    text: getTweetText(tweet),
    postedAt: new Date(tweet.created_at ?? new Date(0).toISOString()),
    conversationId: tweet.conversation_id ?? null,
    isQuote: isQuoteTweet(tweet),
    quotedPostId: getQuotedPostId(tweet),
    media: (tweet.attachments?.media_keys ?? []).map((mediaKey) => {
      const media = mediaByKey.get(mediaKey);

      return {
        mediaKey,
        previewImageUrl: media?.preview_image_url ?? null,
        type: media?.type ?? null,
        url: media?.url ?? null,
      };
    }),
    rawPayload: tweet,
  };
}

export async function lookupUsersByUsername(
  usernames: string[],
  input: {
    bearerToken: string;
    fetchImpl?: typeof fetch;
  },
): Promise<XUser[]> {
  const searchParams = new URLSearchParams({
    usernames: usernames.join(','),
    'user.fields': 'id,name,username',
  });
  const response = await fetchXJson<XUser[]>('/users/by', {
    bearerToken: input.bearerToken,
    searchParams,
    fetchImpl: input.fetchImpl,
  });

  return response.data ?? [];
}

export async function fetchUserTimeline(
  userId: string,
  input: {
    bearerToken: string;
    sinceId?: string | undefined;
    fetchImpl?: typeof fetch;
  },
): Promise<XApiResponse<XTweet[]>> {
  const searchParams = new URLSearchParams({
    exclude: 'replies,retweets',
    max_results: '100',
    expansions: 'attachments.media_keys',
    'media.fields': 'media_key,preview_image_url,type,url',
    'tweet.fields': 'attachments,author_id,conversation_id,created_at,note_tweet,referenced_tweets,text',
  });

  if (input.sinceId) {
    searchParams.set('since_id', input.sinceId);
  }

  return fetchXJson<XTweet[]>(`/users/${userId}/tweets`, {
    bearerToken: input.bearerToken,
    searchParams,
    fetchImpl: input.fetchImpl,
  });
}
