// The limits every list keeps to. They come from the interview, and every list reads them here, so
// no number hides in the loading code.

// The number of rows one request asks for (`Q-PAGE-SIZE`).
export const PAGE_SIZE = 20;

// The most entries a list shows, in its current sort (`Q-MAX-LIST-ENTRIES`). The count still shows
// the real total. Browsers limit the height of an element, Firefox to about 17.9 million pixels, so
// this limit times the row height must stay below that. The unit test of the page window checks it.
export const MAX_LIST_ENTRIES = 100_000;

// The height of every row of a list, in pixels. A virtual list knows where a row is only because
// all rows are equally high.
export const ROW_HEIGHT = 41;

// The highest element Firefox draws, in pixels.
export const HIGHEST_ELEMENT_OF_FIREFOX = 17_900_000;
