export function supportsMongoTransactions(helloResponse) {
  if (!helloResponse || typeof helloResponse !== "object") return false;
  return (typeof helloResponse.setName === "string" && helloResponse.setName.length > 0)
    || helloResponse.msg === "isdbgrid";
}
