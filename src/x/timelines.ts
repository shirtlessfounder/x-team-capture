import { fetchXJson } from './client.js';
import type { XApiResponse, XTweet, XUser } from './types.js';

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
