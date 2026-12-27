// Fixed Task 32 worked example only. Never reads or prints a user's browser money state.
// Run: node --experimental-strip-types scripts/finance-example.mjs
import {
  airbnbIncome,
  airbnbProfit,
  breakEvenNights,
  FINANCE_SETTINGS,
  incomeTax,
  paybackYears,
  rentIncome,
  rentProfit,
  returnOnInvestment,
} from "../lib/finance.ts";
import { euro, percent } from "../lib/format.ts";

const rate = 40,
  nights = 0.6,
  costs = 2500,
  purchase = 120000,
  rent = 600;
const income = airbnbIncome(rate, nights);
const profit = airbnbProfit(rate, nights, costs);
const tenantIncome = rentIncome(rent);
const tenantProfit = rentProfit(rent);
const { tax, emptyWeeks, ownerCosts, daysPerYear, monthsPerYear } = FINANCE_SETTINGS;
const afterTax = 1 - tax;
console.log("Task 32 worked example (assumed tax; Task 33 human verification still pending)");
console.log(
  `Airbnb income: ${euro(rate, "en", 2)} x ${percent(nights)} x ${daysPerYear} = ${euro(income, "en", 2)}`,
);
console.log(`Airbnb tax: ${euro(income, "en", 2)} x ${percent(tax)} = ${euro(incomeTax(income), "en", 2)}`);
console.log(
  `Airbnb profit: ${euro(income, "en", 2)} x ${afterTax} - ${euro(costs, "en", 2)} = ${euro(profit, "en", 2)}`,
);
console.log(
  `Rent income: ${euro(rent, "en", 2)} x ${monthsPerYear} x ${1 - emptyWeeks} = ${euro(tenantIncome, "en", 2)}`,
);
console.log(
  `Rent tax: ${euro(tenantIncome, "en", 2)} x ${percent(tax)} = ${euro(incomeTax(tenantIncome), "en", 2)}`,
);
console.log(
  `Rent profit: ${euro(tenantIncome, "en", 2)} x ${afterTax} - ${euro(ownerCosts, "en", 2)} = ${euro(tenantProfit, "en", 2)}`,
);
console.log(
  `Break-even: (${tenantProfit} + ${costs}) / (${afterTax} x ${rate} x ${daysPerYear}) = ${percent(breakEvenNights(tenantProfit, costs, rate), "en", 4)}`,
);
for (const [label, amount] of [
  ["Airbnb", profit],
  ["Tenant", tenantProfit],
]) {
  console.log(
    `${label} ROI: ${amount} / ${purchase} = ${percent(returnOnInvestment(amount, purchase), "en", 4)}`,
  );
  console.log(
    `${label} payback: ${purchase} / ${amount} = ${paybackYears(purchase, amount).toFixed(4)} years`,
  );
}
