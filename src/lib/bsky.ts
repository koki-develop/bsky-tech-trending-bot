import { AppBskyEmbedExternal, AppBskyFeedPost, AtpAgent } from "@atproto/api";
import { logger } from "./log";
import { PostText } from "./postText";

export const login = async (username: string, password: string) => {
  logger.info("Logging in...");
  const agent = new AtpAgent({ service: "https://bsky.social" });
  await agent.login({ identifier: username, password });

  logger.info("Logged in");
  return agent;
};

export const uploadImage = async (
  agent: AtpAgent,
  image: Uint8Array,
  encoding: string,
) => {
  logger.info("Uploading image...");
  const { data } = await agent.uploadBlob(image, { encoding });

  logger.info("Uploaded image");
  return data.blob;
};

export const post = async (
  agent: AtpAgent,
  { text, facets }: PostText,
  embed?: AppBskyEmbedExternal.Main,
) => {
  const record: Partial<AppBskyFeedPost.Record> &
    Omit<AppBskyFeedPost.Record, "createdAt"> = { text, facets };

  if (embed != null) {
    record.embed = embed;
  }

  logger.info("Posting...", record);
  await agent.post(record);

  logger.info("Posted", record);
};
