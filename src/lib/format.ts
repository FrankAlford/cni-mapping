export type MetricFormat = "percent" | "currency" | "distance" | "decimal" | "number";

export function formatMetricValue(
  value: number | string | null,
  format: MetricFormat,
  options?: { signed?: boolean },
) {
  if (value === null || value === undefined || value === "") {
    return "N/A";
  }

  if (typeof value !== "number") {
    return value;
  }

  const signed = options?.signed && value > 0 ? "+" : "";

  switch (format) {
    case "percent":
      return `${signed}${value.toFixed(1)}%`;
    case "currency":
      return `${signed}${new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      }).format(value)}`;
    case "distance":
      return `${signed}${value.toFixed(2)} mi`;
    case "decimal":
      return `${signed}${value.toFixed(2)}`;
    default:
      return `${signed}${new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 0,
      }).format(value)}`;
  }
}
