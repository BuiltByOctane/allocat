import type { SolarIconName } from "@/components/ui/Icon";
import { fixedCategory } from "@/lib/budget/fixedCategories";

/**
 * The fixed categories (Needs, Wants, Savings, Other) always use their own
 * glyph. Other categories store a free-form `icon` string - an emoji on older
 * budgets, possibly a Material Symbols name. Map it to a Solar bold glyph for
 * kit tiles; unknown values fall back to a keyword match on the category
 * name, then to a neutral widget glyph. All names are string
 * literals so the icon subset script picks them up.
 */
const FALLBACK: SolarIconName = "solar:widget-bold";

const BY_ICON: Record<string, SolarIconName> = {
  // Home & bills
  "🏠": "solar:home-2-bold",
  "🏡": "solar:home-2-bold",
  "🏘️": "solar:buildings-bold",
  "🏢": "solar:buildings-bold",
  "💡": "solar:lightbulb-bold",
  "⚡": "solar:bolt-bold",
  "🧾": "solar:bill-list-bold",
  "📱": "solar:smartphone-bold",
  home: "solar:home-2-bold",
  house: "solar:home-2-bold",
  bolt: "solar:bolt-bold",
  receipt: "solar:bill-list-bold",
  receipt_long: "solar:bill-list-bold",
  // Food
  "🍜": "solar:chef-hat-bold",
  "🍽️": "solar:chef-hat-bold",
  "🍔": "solar:chef-hat-bold",
  "🍕": "solar:pizza-bold",
  "☕": "solar:cup-hot-bold",
  "🛒": "solar:cart-large-2-bold",
  "🥦": "solar:cart-large-2-bold",
  restaurant: "solar:chef-hat-bold",
  local_dining: "solar:chef-hat-bold",
  shopping_cart: "solar:cart-large-2-bold",
  local_cafe: "solar:cup-hot-bold",
  // Transport & travel
  "🚗": "solar:wheel-bold",
  "🚌": "solar:bus-bold",
  "🚇": "solar:tram-bold",
  "⛽": "solar:gas-station-bold",
  "✈️": "solar:airplane-bold",
  "🧳": "solar:suitcase-bold",
  directions_car: "solar:wheel-bold",
  directions_bus: "solar:bus-bold",
  flight: "solar:airplane-bold",
  // Health & care
  "💊": "solar:pills-bold",
  "🏥": "solar:hospital-bold",
  "🧴": "solar:cosmetic-bold",
  "💄": "solar:cosmetic-bold",
  "🏋️": "solar:dumbbell-bold",
  medical_services: "solar:medical-kit-bold",
  health_and_safety: "solar:health-bold",
  fitness_center: "solar:dumbbell-bold",
  // Fun & shopping
  "🎉": "solar:confetti-bold",
  "🎬": "solar:clapperboard-play-bold",
  "🎮": "solar:gamepad-bold",
  "🎵": "solar:music-note-2-bold",
  "🛍️": "solar:bag-heart-bold",
  "👕": "solar:t-shirt-bold",
  "🎁": "solar:gift-bold",
  movie: "solar:clapperboard-play-bold",
  shopping_bag: "solar:bag-heart-bold",
  celebration: "solar:confetti-bold",
  redeem: "solar:gift-bold",
  // Money & goals
  "💰": "solar:safe-2-bold",
  "🏦": "solar:safe-2-bold",
  "💸": "solar:wad-of-money-bold",
  "💳": "solar:card-bold",
  "📈": "solar:graph-up-bold",
  "🎯": "solar:target-bold",
  "🛟": "solar:shield-check-bold",
  "🛡️": "solar:shield-check-bold",
  savings: "solar:safe-2-bold",
  account_balance: "solar:safe-2-bold",
  account_balance_wallet: "solar:wallet-bold",
  credit_card: "solar:card-bold",
  trending_up: "solar:graph-up-bold",
  // Family, pets, learning, misc
  "👶": "solar:smile-circle-bold",
  "🐶": "solar:paw-bold",
  "🐱": "solar:paw-bold",
  "🐾": "solar:paw-bold",
  "📚": "solar:book-2-bold",
  "🎓": "solar:square-academic-cap-bold",
  "📦": "solar:box-bold",
  pets: "solar:paw-bold",
  school: "solar:square-academic-cap-bold",
  inventory_2: "solar:box-bold",
  category: "solar:widget-bold",
};

const BY_KEYWORD: [RegExp, SolarIconName][] = [
  [/rent|emi|home|house|housing/, "solar:home-2-bold"],
  [/grocer/, "solar:cart-large-2-bold"],
  [/food|dining|eat|restaurant/, "solar:chef-hat-bold"],
  [/util|bill|electric|power/, "solar:bill-list-bold"],
  [/transport|travel|commute|fuel|car/, "solar:bus-bold"],
  [/health|medic|insur/, "solar:health-bold"],
  [/fun|entertain|leisure|want/, "solar:bag-heart-bold"],
  [/shop/, "solar:bag-heart-bold"],
  [/sav|invest|goal|fund|wealth/, "solar:safe-2-bold"],
  [/debt|loan|credit/, "solar:card-bold"],
  [/need|essential/, "solar:home-2-bold"],
  [/subscri/, "solar:play-circle-bold"],
  [/gift/, "solar:gift-bold"],
];

export function categoryIcon(icon: string | null | undefined, categoryName?: string | null): SolarIconName {
  const fixed = fixedCategory(categoryName);
  if (fixed) return fixed.icon;
  const key = icon?.trim() ?? "";
  if (key) {
    const hit = BY_ICON[key] ?? BY_ICON[key.replace(/️/g, "")] ?? BY_ICON[`${key}️`];
    if (hit) return hit;
  }
  const name = categoryName?.trim().toLowerCase();
  if (name) {
    for (const [re, glyph] of BY_KEYWORD) if (re.test(name)) return glyph;
  }
  return FALLBACK;
}
