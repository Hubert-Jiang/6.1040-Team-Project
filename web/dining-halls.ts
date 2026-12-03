/** Who pays the dining hall swipe: the host swipes guests in, or each guest brings their own. */
export type SwipePolicy = "HOST_SWIPES" | "BRING_OWN";

export interface DiningHall {
  name: string;
  address: string;
  /** Bon Appétit's page with this hall's menu. */
  menuUrl: string;
}

// Hours and menus for every hall are on Café Bon Appétit. McCormick is left out while it is closed for renovation.
export const DINING_HOURS_URL = "https://mit.cafebonappetit.com/#cafe-hours";
export const DINING_MENUS_URL = "https://mit.cafebonappetit.com/";
export const DINING_INFO_URL = "https://studentlife.mit.edu/dining/";

export const DINING_HALLS: DiningHall[] = [
  { name: "Baker House", address: "362 Memorial Dr", menuUrl: "https://mit.cafebonappetit.com/cafe/baker/" },
  { name: "Maseeh Hall", address: "305 Memorial Dr", menuUrl: "https://mit.cafebonappetit.com/cafe/the-howard-dining-hall-at-maseeh/" },
  { name: "New Vassar", address: "189 Vassar St", menuUrl: "https://mit.cafebonappetit.com/cafe/new-vassar/" },
  { name: "Next House", address: "500 Memorial Dr", menuUrl: "https://mit.cafebonappetit.com/cafe/next/" },
  { name: "Simmons Hall", address: "229 Vassar St", menuUrl: "https://mit.cafebonappetit.com/cafe/simmons/" },
];

/** The dining hall a venue names, matched on the exact name the create form stores, or undefined for a restaurant. */
export function diningHallNamed(venue: string | null | undefined): DiningHall | undefined {
  const wanted = venue?.trim().toLowerCase();
  return wanted ? DINING_HALLS.find((hall) => hall.name.toLowerCase() === wanted) : undefined;
}

export const SWIPE_LABELS: Record<SwipePolicy, { short: string; long: string }> = {
  HOST_SWIPES: { short: "Host swipes you in", long: "The host will swipe you in, so you don't need a meal plan." },
  BRING_OWN: { short: "Bring your own swipe", long: "Bring your own swipe or meal plan, since the host won't swipe guests in." },
};
