export interface TweetRecord {
  id: string;
  text: string;
  cleanText: string;
  date: string; // ISO 8601
  timestamp: number;
  favoriteCount: number;
  retweetCount: number;
  hashtags: string[];
  mentions: { name: string; screenName: string }[];
  urls: { display: string; expanded: string }[];
  mediaFiles: {
    filename: string;
    type: "photo" | "video" | "animated_gif";
    width: number;
    height: number;
  }[];
  lang: string;
  source: string;
  isRetweet: boolean;
}

export interface ProfileInfo {
  username: string;
  displayName: string;
  bio: string;
  website: string;
  location: string;
  avatarUrl: string;
  headerUrl: string;
  createdAt: string;
}

export interface ArchiveMeta {
  tweetCount: number;
  dateRange: { from: string; to: string };
  embeddingModel: string;
  embeddingDimensions: number;
  profile: ProfileInfo;
  generatedAt: string;
}

export interface SearchResult {
  tweet: TweetRecord;
  score: number;
  matchType: "semantic" | "keyword" | "hybrid";
}

export interface SearchFilters {
  dateFrom?: string;
  dateTo?: string;
  hasMedia?: boolean;
  minLikes?: number;
  sortBy?: "relevance" | "date-desc" | "date-asc" | "likes";
}
