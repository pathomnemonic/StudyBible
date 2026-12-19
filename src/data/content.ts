import { getJson } from './loader';
import type { Source } from '../lib/types';

export interface CatenaGroup {
  c: number;
  v1: number;
  v2: number;
  scripture?: string;
  items: { a: string; id: string; l: string; t: string }[];
}
export const getCatena = (book: string) => getJson<{ source: string; groups: CatenaGroup[] }>(`commentary/catena/${book}.json`, true);
export const getGlossa = (book: string) => getJson<Record<string, [string, string][]>>(`commentary/glossa/${book}.json`, true);
/** English translations of the Latin glosses (where made), keyed like the Latin: "chapter.verse". */
export const getGlossaEn = (book: string) => getJson<Record<string, string>>(`commentary/glossa-en/${book}.json`, true).catch(() => null);

export interface LibraryWorkMeta {
  indexOnly?: boolean;
  sectionUrl?: string;
  id: string;
  title: string;
  author: string;
  authorId: string;
  period: string;
  authority: string;
  kind: string;
  year?: string;
  description: string;
  scriptureMode: string;
  translator?: string;
  rightsEvidence?: string;
  printSource?: string;
  source: { name: string; url: string; retrieved: string };
  rights: string;
  format: string;
  sections: { id: string; title: string; scripture: string[]; words: number }[];
}
export const getLibraryIndex = () => getJson<{ generated: string; works: LibraryWorkMeta[] }>('library/index.json', true);
/** [c1, v1, c2, v2, workId, sectionIdx, 's'|'t', snippet] */
export type LibScriptureEntry = [number, number, number, number, string, number, 's' | 't', string, number?];
export const getLibScripture = (book: string) => getJson<LibScriptureEntry[]>(`library/scripture/${book}.json`, true);
export const getWork = (id: string) => getJson<{ id: string; sections: { id: string; title: string; paras: string[]; scripture: string[] }[] }>(`library/works/${id}.json`);
export const getFulltextIndex = () => getJson<{ sections: [string, number][]; postings: Record<string, number[]> }>('library/fulltext-index.json', true);

export interface EpisodeChapter { t: number; title: string }
/** The fields the player actually reads. Any object with these can be played through the podcast player; BiayEpisode extends it with feed-specific metadata. */
export interface PlayableTrack {
  id: string;
  title: string;
  audio: string;
  /** where the player's title links to (default: the episode page) */
  link?: string;
  /** shown on the lock screen */
  artist?: string;
  album?: string;
}

export interface BiayEpisode extends PlayableTrack {
  /** chapter marks: from the show notes' timestamps, or fetched from the feed's chapters file */
  chapters?: EpisodeChapter[];
  chaptersUrl?: string;
  /** a Podcasting 2.0 transcript the publisher offers (<podcast:transcript>), with its media type */
  transcriptUrl?: string;
  transcriptType?: string;
  id: string;
  day: number | null;
  year: number | null;
  kind: 'day' | 'bonus';
  title: string;
  short: string;
  date: string;
  duration: number | null;
  audio: string;
  page: string;
  player?: string;
  description: string;
  passages: string[];
  passageSource: string;
  /** Catechism paragraph ranges the episode covers (Catechism in a Year) */
  ccc?: [number, number][];
  /** where the player’s title links to (default: the episode page) */
  link?: string;
  /** shown on the lock screen */
  artist?: string;
  album?: string;
}
export interface BiayData {
  meta: Record<string, string>;
  days: Record<string, { passages: string[]; title?: string }>;
  episodes: BiayEpisode[];
}
export const getBiay = () => getJson<BiayData>('media/biay.json', true);

export interface DoctrineTopic {
  id: string;
  title: string;
  summary: string;
  ccc: [number, number][];
  scripture: string[];
  docs: string[];
  related: string[];
  keywords: string[];
}
export interface DoctrineDoc {
  title: string;
  body: string;
  level: string;
  url: string;
}
export interface DoctrineData {
  levels: Record<string, string>;
  documents: Record<string, DoctrineDoc>;
  topics: DoctrineTopic[];
}
export const getDoctrine = () => getJson<DoctrineData>('doctrine/doctrine.json', true);
export const getCccLinks = () => getJson<{ links: { ref: string; para: number; kind: 'quotation' | 'discussion'; verifiedOn: string }[] }>('doctrine/ccc-links.json', true);
export const getOverviews = () => getJson<Record<string, string>>('doctrine/book-overviews.json', true);
export const getSources = () => getJson<{ sources: Source[] }>('registry/sources.json', true);
export const getAuthors = () => getJson<{ authors: Record<string, { name: string; dates: string; period: string; bio: string }> }>('registry/authors.json', true);

export const cccUrl = (para: number) => `https://www.scborromeo.org/ccc/para/${para}.htm`;
export const CCC_OFFICIAL = 'https://www.vatican.va/archive/ENG0015/_INDEX.HTM';

export interface Entity { id: string; name: string; kind: 'person' | 'place'; aliases: string[]; passages: string[] }
export const getEntities = () => getJson<Entity[]>('doctrine/entities.json', true);

/** [c1, v1, c2, v2, text] */
export type HaydockEntry = [number, number, number, number, string];
export interface ChallonerBook {
  intro: string;
  chapters: Record<string, string>;
  notes: [number, number, number, number, string][];
}
export const getChalloner = (book: string) => getJson<ChallonerBook>(`commentary/challoner/${book}.json`, true);
export const getHaydock = (book: string) => getJson<HaydockEntry[]>(`commentary/haydock/${book}.json`, true);

/** [c1, v1, c2, v2, resourceId] */
export type ResourceRef = [number, number, number, number, string];
export interface ResourceRow {
  id: string;
  source: string;
  type: string;
  title: string;
  url: string;
  author?: string;
  date?: string;
  how: 'publisher-supplied' | 'human-reviewed' | 'url-slug' | 'feed-lectionary' | 'url-pattern';
  note?: string;
  tags?: string[];
  show?: string;
  basis?: 'page-read' | 'title-and-summary' | 'lectionary-confirmed' | 'lectionary-date' | 'url-pattern';
  audio?: string;
  reviewedBy?: string;
  reviewedOn?: string;
}
export interface ResourceSource {
  id: string;
  name: string;
  kind: string;
  site: string;
  section: string;
  policy?: string;
  search?: string;
  youtubeQuery?: string;
  podcastQuery?: string;
  group?: 'creators' | 'scholars';
}
export const getResourceSources = () => getJson<ResourceSource[]>('resources/sources.json', true);
export const getResourceRefs = (book: string) => getJson<ResourceRef[]>(`resources/${book}.json`, true);
export const getResourceCatalog = () => getJson<Record<string, ResourceRow>>('resources/catalog.json', true);

/** [c1, v1, c2, v2, documentIndex, articleNumber] */
export type MagisteriumRef = [number, number, number, number, number, number];
export interface MagisteriumDoc {
  id: string;
  title: string;
  short: string;
  author: string;
  date: string;
  kind: string;
  focus: string;
  url: string;
  era: string;
  articles: number;
  citations: number;
}
export const getMagisteriumRefs = (book: string) => getJson<MagisteriumRef[]>(`magisterium/${book}.json`, true);
export const getMagisteriumIndex = () => getJson<{ generated: string; documents: MagisteriumDoc[] }>('magisterium/index.json', true);

export interface Place {
  n: string;
  r?: string;
  lat: number;
  lon: number;
  /** approximate location */
  a?: 1;
  c?: string;
  v: string[];
  nv: number;
}
export const getPlaces = () => getJson<(Place | null)[]>('maps/places.json', true);
/** [chapter, verse, placeIndex] in anchor numbering */
export const getPlacesByBook = (book: string) => getJson<[number, number, number][]>(`maps/by-book/${book}.json`, true);
export const getTopicIndex = () => getJson<[string, number][]>('topics/index.json', true);
export const getTopics = () => getJson<Record<string, [string, number][]>>('topics/topics.json', true);
/** [c1, v1, c2, v2, topicIndex, score] */
export const getTopicsByBook = (book: string) => getJson<[number, number, number, number, number, number][]>(`topics/by-book/${book}.json`, true);
export const getAttributions = () => Promise.all([getJson<{ attribution: string }>('maps/_meta.json', true), getJson<{ attribution: string }>('topics/_meta.json', true)]);

/** Easton's and Smith's Bible dictionaries and Nave's Topical Bible, cut into chunks of 200 entries (see scripts/ingest/dictindex.ts) */
export type DictRow = [number, number, number, number, number, number]; // c1, v1, c2, v2, 0 Easton | 1 Smith, entry
export const getDictByBook = (book: string) => getJson<DictRow[]>(`dictionary/by-book/${book}.json`, true).catch(() => null);
export const getDictChunk = (id: 'easton' | 'smith', n: number) => getJson<{ term: string; text: string[] }[]>(`dictionary/${id}-${n}.json`, true).catch(() => null);
export const getNaveByBook = (book: string) => getJson<[number, number, number, number, number][]>(`dictionary/nave-by-book/${book}.json`, true).catch(() => null);
export const getNaveChunk = (n: number) => getJson<{ topic: string; see?: string[]; subtopics: string[] }[]>(`dictionary/nave-${n}.json`, true).catch(() => null);

/** People named in a passage: STEPBible's name list (CC BY) and Theographic (CC BY-SA); see docs/DATA_SOURCES.md */
export const getStepNamesByBook = (book: string) => getJson<[number, number, number, number, number][]>(`reference/step/names-by-book/${book}.json`, true).catch(() => null);
export const getStepNamesChunk = (n: number) => getJson<{ name: string; kind: string; type?: string; meaning?: string; notes: string[] }[]>(`reference/step/names-${n}.json`, true).catch(() => null);
export const getPeopleByBook = (book: string) => getJson<[number, number, number, number, number][]>(`reference/theographic/people-by-book/${book}.json`, true).catch(() => null);
export const getPeopleChunk = (n: number) => getJson<{ name: string; aliases?: string[]; gender?: string; father?: string; mother?: string; siblings?: string[]; partners?: string[]; children?: string[]; first?: string }[]>(`reference/theographic/people-${n}.json`, true).catch(() => null);

/** Cornelius a Lapide's Great Commentary (English, 1908) for the New Testament books the edition covers: rows [c1, v1, c2, v2, text] */
export const getLapide = (book: string) => getJson<[number, number, number, number, string][]>(`commentary/lapide/${book}.json`, true).catch(() => null);

/** The Catholic Encyclopedia (1913): which articles cite a verse, and the articles themselves */
export const getEncByBook = (book: string) => getJson<[number, number, number, number, number][]>(`encyclopedia/by-book/${book}.json`, true).catch(() => null);
export const getEncList = () => getJson<{ slug: string; title: string; kind: string; words: number }[]>('encyclopedia/list.json', true).catch(() => null);
export interface EncArticle { slug: string; title: string; author?: string; url: string; blocks: (string | { h: string } | { q: string })[] }
export const getEncArticle = (slug: string) => getJson<EncArticle>(`encyclopedia/a/${slug}.json`, true).catch(() => null);
