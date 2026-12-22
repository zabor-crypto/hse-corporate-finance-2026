const plurals = new Intl.PluralRules("ru");

export function russianCount(count: number, forms: readonly [string, string, string]) {
  const category = plurals.select(count);
  return `${count} ${forms[category === "one" ? 0 : category === "few" ? 1 : 2]}`;
}

export const taskCount = (count: number) => russianCount(count, ["задание", "задания", "заданий"]);
