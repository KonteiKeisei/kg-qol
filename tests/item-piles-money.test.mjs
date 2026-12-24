import test from "node:test";
import assert from "node:assert/strict";
import { isUsMoney, fixCurrencies, formatCents, moneyText, isCustomised, guardIntegration } from "../scripts/item-piles-money.mjs";

const coin = (name, key, exchangeRate, abbreviation, primary = false) =>
  ({ type: "attribute", name, abbreviation, exchangeRate, primary, data: { path: `system.currency.${key}` } });
const usd = () => [coin("Dollars", "pp", 100, "${#}"), coin("Quarters", "gp", 25, "{#*25}¢"), coin("Dimes", "ep", 10, "{#*10}¢"),
  coin("Nickels", "sp", 5, "{#*5}¢"), coin("Pennies", "cp", 1, "{#}¢", true)];
const dnd = () => [coin("Platinum", "pp", 10, "{#}PP"), coin("Gold", "gp", 1, "{#}GP", true), coin("Electrum", "ep", 0.5, "{#}EP"),
  coin("Silver", "sp", 0.1, "{#}SP"), coin("Copper", "cp", 0.01, "{#}CP")];
const isNewer = (a, b) => a.localeCompare(b, "en", { numeric: true }) > 0;

test("prices read as dollars and cents", () => {
  for (const [from, to] of [["1 qtr", "25¢"], ["3 qtr", "75¢"], ["3 dol", "$3"], ["1 dol 1 qtr", "$1.25"], ["2 qtr 2 dime", "70¢"],
    ["5 dol 1 nkl", "$5.05"], ["1200 dol", "$1,200"], ["2 dol, 3 qtr, and 4 penny", "$2.79"], ["0 penny", "0¢"],
    ["Buy for 12 qtr?", "Buy for $3?"]]) assert.equal(moneyText(from), to);
});

test("other text is left alone", () => {
  for (const text of ["Penny Dreadful", "2 dimes", "3 dollars", "Mk3 qtr", "5GP 3SP", "3 dol-lies", "$3", "75¢"]) assert.equal(moneyText(text), text);
  assert.equal(moneyText(moneyText("1 dol 1 qtr")), "$1.25");
});

test("cents", () => assert.deepEqual([0, 99, 100, 150, 123456].map(formatCents), ["0¢", "99¢", "$1", "$1.50", "$1,234.56"]));

test("US money is told apart from D&D coins", () => {
  assert.equal(isUsMoney(usd()), true);
  assert.equal(isUsMoney(usd().map(c => ({ ...c, exchangeRate: c.exchangeRate / 25 }))), true);
  assert.equal(isUsMoney(dnd()), false);
  assert.equal(isUsMoney(usd().slice(1)), false);
  assert.equal(isUsMoney(undefined), false);
  assert.equal(fixCurrencies(dnd()), null);
});

test("labels, rates and the primary coin are put right, the rest is kept", () => {
  const wrong = usd().map(c => ({ ...c, stores: [{ on: "actor" }], exchangeRate: c.exchangeRate / 25, primary: c.name === "Quarters" }));
  const fixed = fixCurrencies(wrong);
  assert.deepEqual(fixed.map(c => [c.name, c.abbreviation, c.exchangeRate, c.primary]), [["Dollars", "{#} dol", 100, false],
    ["Quarters", "{#} qtr", 25, false], ["Dimes", "{#} dime", 10, false], ["Nickels", "{#} nkl", 5, false], ["Pennies", "{#} penny", 1, true]]);
  assert.deepEqual(fixed[0].stores, [{ on: "actor" }]);
  assert.equal(fixCurrencies(fixed), null, "settles after one pass");
});

test("an update cannot reset a world's own currencies", () => {
  const data = { VERSION: "1.0.14", CURRENCIES: dnd(), SOFT_MIGRATIONS: { "1.0.12-1.0.14": { A: 1 } } };
  const run = (saved, currencies, secondary = []) => guardIntegration(data, { saved, currencies, secondary, isNewer });
  assert.deepEqual(run("1.0.9", usd()).SOFT_MIGRATIONS["1.0.9-1.0.14"], {});
  assert.deepEqual(run("1.0.9", usd()).SOFT_MIGRATIONS["1.0.12-1.0.14"], { A: 1 });
  assert.ok(run("1.0.9", dnd(), [{ name: "Agate" }]).SOFT_MIGRATIONS["1.0.9-1.0.14"], "custom gems count");
  assert.equal(run("1.0.9", dnd()), data, "default coins still update normally");
  assert.equal(run("1.0.12", usd()), data, "a real migration is not replaced");
  assert.equal(run("1.0.14", usd()), data);
  assert.equal(run("0.0.0", usd()), data, "a new world, or the reset button, still gets defaults");
  assert.equal(isCustomised([], [], dnd()), false);
});
