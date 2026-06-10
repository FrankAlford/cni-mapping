import type { MetricFormat } from "@/lib/format";

export type Metric = {
  key: string;
  metroKey: string;
  category: string;
  categoryLabel: string;
  label: string;
  source: string | null;
  format: MetricFormat;
};

export type ProjectMetricValue = {
  site: number | string | null;
  metro: number | string | null;
  difference: number | null;
};

export type Project = {
  id: string;
  slug: string;
  projectName: string;
  city: string;
  state: string;
  metroId: string;
  metroName: string;
  grantType: string;
  grantYear: string;
  grantAmount: number | null;
  housingType: string;
  leadApplicant: string;
  coApplicant: string;
  metrics: Record<string, ProjectMetricValue>;
};

export type Overview = {
  projectCount: number;
  metroCount: number;
  metricCount: number;
  categories: Array<{ key: string; label: string; count: number }>;
  featuredMetrics: Array<{ key: string; label: string; category: string }>;
};
