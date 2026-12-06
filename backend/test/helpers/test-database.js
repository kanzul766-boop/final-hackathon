function databaseNameFromUri(uri, variableName) {
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error(`${variableName} must be a valid MongoDB URI`);
  }
  if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
    throw new Error(`${variableName} must be a valid MongoDB URI`);
  }

  const pathName = parsed.pathname.split("/").filter(Boolean)[0];
  const databaseName = pathName || parsed.searchParams.get("dbName") || "";
  if (!databaseName) throw new Error(`${variableName} must include a database name`);
  try {
    return decodeURIComponent(databaseName);
  } catch {
    throw new Error(`${variableName} must include a valid database name`);
  }
}

export function validateTestDatabaseUri(testUri, productionUri) {
  if (typeof testUri !== "string" || !testUri.trim()) {
    throw new Error("TEST_MONGODB_URI is required");
  }
  if (typeof productionUri !== "string" || !productionUri.trim()) {
    throw new Error("MONGODB_URI is required to validate test database isolation");
  }
  if (testUri === productionUri) {
    throw new Error("TEST_MONGODB_URI must not equal MONGODB_URI");
  }

  const testDatabaseName = databaseNameFromUri(testUri, "TEST_MONGODB_URI");
  const productionDatabaseName = databaseNameFromUri(productionUri, "MONGODB_URI");
  if (!/test/i.test(testDatabaseName)) {
    throw new Error('TEST_MONGODB_URI database name must contain "test"');
  }
  if (testDatabaseName.toLowerCase() === productionDatabaseName.toLowerCase()) {
    throw new Error("TEST_MONGODB_URI database name must differ from MONGODB_URI");
  }
  return testDatabaseName;
}
