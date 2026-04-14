export type XReferencedTweet = {
  id: string;
  type: 'replied_to' | 'quoted' | 'retweeted';
};

export type XTweetMediaAttachment = {
  media_keys?: string[];
};

export type XTweet = {
  id: string;
  text?: string;
  note_tweet?: {
    text?: string;
  };
  created_at?: string;
  conversation_id?: string;
  author_id?: string;
  attachments?: XTweetMediaAttachment;
  referenced_tweets?: XReferencedTweet[];
};

export type XMedia = {
  media_key: string;
  type?: string;
  url?: string;
  preview_image_url?: string;
};

export type XUser = {
  id: string;
  username: string;
  name?: string;
};

export type XApiError = {
  detail?: string;
  message?: string;
  title?: string;
};

export type XApiResponse<T> = {
  data?: T;
  includes?: {
    media?: XMedia[];
    users?: XUser[];
  };
  errors?: XApiError[];
  detail?: string;
  title?: string;
};
