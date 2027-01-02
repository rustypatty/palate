export type Rating = 'wow' | 'loved' | 'liked' | 'wouldnt';

export type WineStyle =
  | 'red'
  | 'white'
  | 'rose'
  | 'sparkling'
  | 'orange'
  | 'dessert'
  | 'fortified';

/**
 * A bottle photo either lives on-device (uploaded or downloaded and resized),
 * or, when the source host blocks downloads, as a remote URL we display directly.
 */
export type Photo =
  | { kind: 'local'; blobId: string; source?: PhotoSource }
  | { kind: 'remote'; url: string; source?: PhotoSource };

export interface PhotoSource {
  /** Where the photo came from, e.g. "Open Food Facts" or a site's hostname. */
  name: string;
  /** Page the user can visit to double-check the photo. */
  pageUrl?: string;
  /** Title of the product as the source described it. */
  title?: string;
}

export type WineList = 'want' | 'passed';

export interface StoreOffer {
  /** A store id from lib/stores, e.g. "totalwine". */
  storeId: string;
  url: string;
  price: number | null;
}

export interface LikeBottle {
  key: string;
  producer: string;
  wine: string;
  vintage: string;
  region: string;
  country: string;
  grapes: string[];
  style: WineStyle;
  /** Where it's sold, cheapest first. Every URL turned up in a search of that store's site. */
  offers: StoreOffer[];
  /** A product photo of the same producer and cuvée from another shop, or null. */
  image: { url: string; pageUrl: string; siteName: string } | null;
  /** True once the photo was checked to be a real bottle shot (image null: none found). */
  photoChecked?: boolean;
  reason: string;
}

export interface LikeThisCache {
  at: number;
  bottles: LikeBottle[];
  tips: string[];
  /** What the search covered, so the page can say what happened. */
  checked?: { pages: number; suggested: number; byStore: Record<string, number> };
}

export interface Suggestion {
  reason: string;
  /** Store or source it was suggested from, e.g. "Pogo's". */
  source: string;
  url?: string;
  /** The store listing it came from, so "Not for me" hides exactly that listing. */
  key?: string;
  at: number;
}

/** A bottle from an imported wishlist: shown together on Want to try, your priorities first. */
export interface Wish {
  collection: string;
  /** "Benchmark", "Prestige", "Icon", "Legend", "Trophy", "White Icon"… */
  tier: string;
  /** Your own order of bottles to try first (1 = first), when you gave one. */
  priority: number | null;
  /** Usual US price for a 750 ml bottle, a range; open-ended when it can go much higher. */
  priceMin: number;
  priceMax: number | null;
  openEnded: boolean;
}

/** One price seen for a watched bottle. */
export interface PricePoint {
  /** When it was seen (ISO date and time). */
  date: string;
  price: number;
  /** Store name, e.g. "Total Wine". */
  store: string;
  url: string;
}

export interface AboutWine {
  text: string;
  sourceName: string;
  sourceUrl: string;
}

export interface Wine {
  id: string;
  producer: string;
  /** Cuvée / wine name, e.g. "Monte Bello" or "Brut Réserve". */
  name: string;
  /** A year, 'NV' for non-vintage, or null when unknown. */
  vintage: number | 'NV' | null;
  country: string;
  region: string;
  grapes: string[];
  style: WineStyle | null;
  /** Price paid per bottle, in the app's currency. */
  price: number | null;
  store: string;
  rating: Rating | null;
  /** Bottles currently on hand. */
  owned: number;
  notes: string;
  /** ISO date (yyyy-mm-dd) last tasted. */
  tastedOn: string | null;
  barcode: string;
  photo: Photo | null;
  /**
   * You've settled this wine's picture: the photo shown is the one you approved (or picked),
   * or, with no photo, the drawn bottle you chose. The photo finder never changes it.
   */
  photoLocked?: boolean;
  /** Alcohol by volume (%), as read from the label. */
  abv?: number | null;
  /** Published tasting notes (winery/shop), summarised — kept apart from the user's own notes. */
  about?: AboutWine | null;
  /** Palate's written description of this wine for you, kept so reopening the page is free. */
  take?: WineTake | null;
  /**
   * Not part of the collection: a wine saved to try later ('want') or a suggestion
   * dismissed as "Not for me" ('passed'). Stored as wines so they sync like the rest.
   */
  list?: WineList | null;
  /** Why and where this wine was suggested, kept after it joins the collection. */
  suggestion?: Suggestion | null;
  /** From a wishlist you imported (e.g. "Italy & France: Great Wines"): its tier, your priority and the usual price. */
  wish?: Wish | null;
  /** Bottles like this one found at your stores, saved so reopening the page is free. */
  likeThis?: LikeThisCache | null;
  /** No longer used: Loved wines and Want to try bottles are watched unless `watchOff` (see priceWatch.ts). */
  watch?: boolean;
  /** You switched the price watch off for this bottle (the bell). */
  watchOff?: boolean;
  /** Prices seen by the price watch, oldest first. */
  priceHistory?: PricePoint[];
  /** "Learn": why this wine tastes the way it does, written once and kept (see learn.ts). */
  lesson?: WineLesson | null;
  /** When this bottle is at its best (see drinkWindow.ts). */
  drinkWindow?: DrinkWindow | null;
  /** Blind tastings of this wine, oldest first (see blind.ts). */
  blind?: BlindTasting[];
  /**
   * When each field was last changed (ms), so edits made to different fields on two devices
   * are combined by sync rather than one copy replacing the other. Absent on older wines.
   */
  fieldTimes?: Partial<Record<keyof Wine, number>>;
  createdAt: number;
  updatedAt: number;
}

export type BlindPrice = 'under20' | '20to40' | 'over40';

/** What you guessed before the reveal. null: "Not sure". */
export interface BlindGuess {
  style: WineStyle | null;
  grape: string | null;
  country: string | null;
  region: string | null;
  vintage: number | null;
  price: BlindPrice | null;
  /** What you noticed, e.g. "Red fruit", "High acid". */
  noticed: string[];
}

/** One blind tasting: the guess, the score, the rating you gave without seeing the label. */
export interface BlindTasting {
  at: number;
  guess: BlindGuess;
  rating: Rating | null;
  right: number;
  /** How many things could be checked (unknown answers, like a missing price, don't count). */
  of: number;
  /** Claude's lesson, asked for with Explain; kept so reopening is free. */
  explain?: { text: string; tip: string } | null;
}

/** The years a bottle is at its best, inclusive. */
export interface DrinkWindow {
  from: number;
  to: number;
  /** 'take': read from Palate's take; 'claude': estimated by Claude. */
  source: 'take' | 'claude';
  /** The vintage it was worked out for: a different vintage needs a new window. */
  vintage: Wine['vintage'];
}

/** One lesson card's headline: "Tempranillo" / "Cherry and leather, with a bright lift" / "Tannins: the drying grip…". */
export interface LessonCard {
  big: string;
  title: string;
  /** "Term: plain-word definition", or empty. */
  term: string;
}

/** Why a wine tastes the way it does: the grape, the place, the making, and one thing to taste for. */
export interface WineLesson {
  grape: string;
  place: string;
  making: string;
  tasteFor: string;
  /** Each card's headline: one big word, a short title, and an optional plain-word definition (grape, place, making, taste for). */
  cards?: [LessonCard, LessonCard, LessonCard, LessonCard];
  /** Format version (learn.ts LESSON_VERSION): older lessons are rewritten once. */
  v?: number;
  writtenAt: number;
}

/** What a wine is, how it tastes, how it fits your taste and how to serve it — written by Claude from what it knows. */
export interface WineTake {
  whatItIs: string;
  taste: string;
  fit: string;
  serve: string;
  caveat: string;
  writtenAt: number;
  /** Your rating when it was written: a different rating since means "For you" may be out of date. */
  rating: Rating | null;
  /** 'catalog': the shared description from Palate's wine catalog (no "For you" part); otherwise written by Claude for you. */
  source?: 'catalog' | 'claude';
}

export type WineDraft = Omit<Wine, 'id' | 'createdAt' | 'updatedAt'>;

export interface StoredPhoto {
  id: string;
  blob: Blob;
  width: number;
  height: number;
  /** True once the photo is stored online. */
  uploaded?: boolean;
}

export interface Deletion {
  id: string;
  deletedAt: number;
}
