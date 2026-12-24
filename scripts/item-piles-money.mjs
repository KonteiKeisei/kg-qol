// Item Piles: US money shown as dollars and cents (1.12.37). Item Piles itself is not edited.
//
// Item Piles writes money as text ("3 qtr") for people to read, and in places reads that same text back to
// move coins (loot tables, giving coins, editing a pile). If quarters, dimes, nickels and pennies all end in
// "¢" it can no longer tell them apart. So each coin keeps a plain, unique label inside Item Piles, and this
// turns those labels into "$1.25" only in Item Piles windows and chat cards, after its own code is done.
//
// It also:
//  - keeps the coin list right (rates, labels, Pennies as the primary coin), since any other primary makes
//    Item Piles misprice everything;
//  - stops Item Piles replacing a world's own currencies with PP/GP/SP when its D&D module has newer data;
//  - tells the GM when that D&D module is off, which makes Item Piles read "3 quarters" as 3 pennies.
//
// A world only counts as US money when its five coins are worth 100:25:10:5:1, so D&D coins are left alone.

const MODULE_ID = "kg-qol";
const SETTING = "itemPilesMoney";
const IP = "item-piles";
const COMPANION = "itempilesdnd5e";
const COINS = {
  "system.currency.pp": { cents: 100, label: "dol" },
  "system.currency.gp": { cents: 25, label: "qtr" },
  "system.currency.ep": { cents: 10, label: "dime" },
  "system.currency.sp": { cents: 5, label: "nkl" },
  "system.currency.cp": { cents: 1, label: "penny" }
};
const CENTS = Object.fromEntries(Object.values(COINS).map(({ label, cents }) => [label, cents]));
const AMOUNT = `(\\d[\\d,]*(?:\\.\\d+)?) ?(${Object.keys(CENTS).join("|")})(?![\\w-])`;
const JOIN = "(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+|\\s+)";
const ONE = new RegExp(AMOUNT, "g");
const RUN = new RegExp(`(?<![\\w.])${AMOUNT}(?:${JOIN}${AMOUNT})*`, "g");

/* -------------------------------------------- */
/*  Pure helpers (tested in tests/)             */
/* -------------------------------------------- */

const coinOf = currency => COINS[currency?.data?.path];

/** Five coins, worth 100:25:10:5:1 whatever the base rate. */
export function isUsMoney(currencies) {
  if (!Array.isArray(currencies) || (currencies.length !== 5)) return false;
  const penny = currencies.find(c => c?.data?.path === "system.currency.cp")?.exchangeRate;
  if (!(penny > 0) || (new Set(currencies.map(c => c?.data?.path)).size !== 5)) return false;
  return currencies.every(c => coinOf(c) && (Math.abs((c.exchangeRate / penny) - coinOf(c).cents) < 1e-6));
}

/** The corrected list, or null when it is not US money or already right. */
export function fixCurrencies(currencies) {
  if (!isUsMoney(currencies)) return null;
  let changed = false;
  const fixed = currencies.map(currency => {
    const { cents, label } = coinOf(currency);
    const want = { abbreviation: `{#} ${label}`, exchangeRate: cents, primary: cents === 1 };
    if (Object.entries(want).every(([k, v]) => currency[k] === v)) return currency;
    changed = true;
    return { ...currency, ...want };
  });
  return changed ? fixed : null;
}

/** 75 -> "75¢", 300 -> "$3", 125 -> "$1.25" */
export function formatCents(cents) {
  cents = Math.round(cents * 100) / 100;
  if (cents < 100) return `${cents}¢`;
  const dollars = cents / 100;
  const digits = Number.isInteger(dollars) ? 0 : 2;
  return `$${dollars.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** "12 qtr" -> "$3", "2 qtr 2 dime" -> "70¢". Text without coin labels comes back unchanged. */
export function moneyText(text) {
  return text.replace(RUN, run => {
    let cents = 0;
    for (const [, amount, label] of run.matchAll(ONE)) cents += Number(amount.replaceAll(",", "")) * CENTS[label];
    return formatCents(cents);
  });
}

/** Whether a world's lists differ from what the D&D module would replace them with. */
export function isCustomised(currencies, secondary, defaults) {
  if (secondary?.length) return true;
  if (!currencies?.length) return false;
  const key = list => JSON.stringify((list ?? []).map(c => [c.data?.path ?? c.data?.uuid ?? c.name, c.name, c.abbreviation, c.exchangeRate, !!c.primary]));
  return key(currencies) !== key(defaults);
}

/** Gives Item Piles an empty migration to run, in place of resetting every currency to the defaults. */
export function guardIntegration(data, { saved, currencies, secondary, isNewer }) {
  if (!data?.VERSION || !saved || (saved === "0.0.0") || !isNewer(data.VERSION, saved)) return data;
  if (!isCustomised(currencies, secondary, data.CURRENCIES)) return data;
  const step = `${saved}-${data.VERSION}`;
  if (data.SOFT_MIGRATIONS?.[step]) return data;
  return { ...data, SOFT_MIGRATIONS: { ...data.SOFT_MIGRATIONS, [step]: {} } };
}

/* -------------------------------------------- */
/*  Foundry                                     */
/* -------------------------------------------- */

const read = key => { try { return game.settings.get(IP, key); } catch { return undefined; } };
let usMoney = false;

function convert(root) {
  if (!usMoney || !root) return;
  const fix = node => {
    if (node.parentElement?.closest("textarea, script, style, [contenteditable='true']")) return;
    const text = moneyText(node.data);
    if (text !== node.data) node.data = text;
  };
  if (root.nodeType === Node.TEXT_NODE) return fix(root);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) fix(walker.currentNode);
}

const watched = new WeakSet();
function watchWindow(element) {
  if (!element.matches?.(".item-piles-app, .item-piles") || watched.has(element)) return;
  watched.add(element);
  convert(element);
  // Runs before the browser paints, so the coin labels are never seen.
  new MutationObserver(changes => {
    for (const change of changes) {
      if (change.type === "characterData") convert(change.target);
      else change.addedNodes.forEach(convert);
    }
  }).observe(element, { childList: true, characterData: true, subtree: true });
}

const isActiveGM = () => game.users.activeGM?.isSelf === true;

async function keepCurrenciesRight() {
  const currencies = read("currencies");
  usMoney = isUsMoney(currencies);
  if (!isActiveGM()) return;
  const fixed = fixCurrencies(currencies);
  if (fixed) {
    console.log(`${MODULE_ID} | Item Piles currencies before the dollars and cents fix:`, JSON.stringify(currencies));
    await game.settings.set(IP, "currencies", fixed);
    ui.notifications.info("KG QoL: Item Piles is set up for dollars and cents (Pennies is the primary coin).");
  }
  // Merchants and piles with a currency list of their own.
  for (const actor of game.actors) {
    const own = fixCurrencies(actor.flags?.[IP]?.data?.overrideCurrencies);
    if (own) await actor.update({ [`flags.${IP}.data.overrideCurrencies`]: own });
  }
}

function warnCompanionOff() {
  const companion = game.modules.get(COMPANION);
  if (!game.user.isGM || (game.system.id !== "dnd5e") || companion?.active) return;
  const need = companion?.relationships?.requires?.find?.(r => r.id === IP)?.compatibility?.minimum;
  const have = game.modules.get(IP).version;
  const why = !companion ? "It isn't installed."
    : (need && foundry.utils.isNewerVersion(need, have)) ? `It needs Item Piles ${need} or newer and you have ${have}, so Foundry keeps turning it off. Update Item Piles.`
      : "Turn it on in Manage Modules.";
  ui.notifications.error(`Shop prices are wrong: the module "Item Piles: D&D 5e" is off, so Item Piles reads quarters as pennies. ${why}`, { permanent: true });
}

if (globalThis.Hooks) {
  Hooks.once("init", () => {
    game.settings.register(MODULE_ID, SETTING, {
      name: "Item Piles: dollars and cents",
      hint: "In worlds whose five coins are worth 100, 25, 10, 5 and 1, Item Piles shows prices like $1.25 and keeps those coins set up correctly. Also stops an Item Piles update from replacing a world's own currencies. Worlds with D&D coins look the same as before.",
      scope: "world", config: !!game.modules.get(IP)?.active, type: Boolean, default: true, requiresReload: true
    });
  });

  // Item Piles registers its D&D data 100 ms after ready, then compares versions, so this has to be in place first.
  Hooks.once("setup", () => {
    const API = game.itempiles?.API;
    if (!game.modules.get(IP)?.active || !API || !game.settings.get(MODULE_ID, SETTING)) return;
    const original = API.addSystemIntegration;
    if (typeof original === "function") API.addSystemIntegration = function(data, ...args) {
      let guarded = data;
      try {
        guarded = guardIntegration(data, { saved: read("systemVersion"), currencies: read("currencies"),
          secondary: read("secondaryCurrencies"), isNewer: foundry.utils.isNewerVersion });
      } catch (err) { console.error(`${MODULE_ID} | Item Piles currency guard`, err); }
      return original.call(this, guarded, ...args);
    };

    Hooks.on("renderChatMessageHTML", (message, html) => {
      if (message.flags?.[IP] || html.querySelector("[class*='item-pile']")) convert(html);
    });
    const onSetting = setting => { if (setting.key === `${IP}.currencies`) keepCurrenciesRight(); };
    Hooks.on("updateSetting", onSetting);
    Hooks.on("createSetting", onSetting);
    usMoney = isUsMoney(read("currencies"));
  });

  Hooks.once("ready", () => {
    if (!game.modules.get(IP)?.active || !game.settings.get(MODULE_ID, SETTING)) return;
    keepCurrenciesRight();
    if (usMoney) warnCompanionOff();
    for (const element of document.body.children) watchWindow(element);
    new MutationObserver(changes => {
      for (const change of changes) change.addedNodes.forEach(node => { if (node.nodeType === Node.ELEMENT_NODE) watchWindow(node); });
    }).observe(document.body, { childList: true });
  });
}
