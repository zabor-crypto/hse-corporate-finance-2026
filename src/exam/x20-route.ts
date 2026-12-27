export const x20ListRoute = "exam/FINAL/x20";

export function x20RouteFromBlueprint(id?: string) {
  const number = /^FINAL-X20-(0[1-9]|10)$/.exec(id ?? "")?.[1];
  return number ? `${x20ListRoute}/${number}` : undefined;
}

export function isX20ProblemId(id: string) {
  return /^FINAL-X20-(0[1-9]|10)-(0[1-9]|1[0-9]|20)$/.test(id);
}
