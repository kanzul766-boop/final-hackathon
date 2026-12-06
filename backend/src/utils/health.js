export function getHealthStatus(connectionReadyState) {
  const ready = connectionReadyState === 1;
  return {
    statusCode: ready ? 200 : 503,
    body: {
      status: ready ? "ok" : "unavailable",
      service: "sahulat-api",
    },
  };
}
