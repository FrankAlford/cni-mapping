"use client";

import { useEffect, useMemo, useState } from "react";

import { formatMetricValue } from "@/lib/format";
import type { Metric, Overview, Project, ProjectMetricValue } from "@/lib/data-types";

type Props = {
  metrics: Metric[];
  projects: Project[];
  overview: Overview;
  selectedProjectId?: string;
  onSelectedProjectChange?: (projectId: string) => void;
};

type MetricEntry = {
  metric: Metric;
  values: ProjectMetricValue;
};

type SortKey = "difference" | "metro" | "metroValue" | "project" | "site";
type ProjectDetailSortKey = "difference" | "metric" | "metro" | "site";
type SortDirection = "asc" | "desc";

function getDefaultMetric(metrics: Metric[], category: string) {
  return (
    metrics.find((metric) => metric.category === category && metric.key === "pm25")?.key ??
    metrics.find((metric) => metric.category === category)?.key ??
    metrics[0]?.key ??
    ""
  );
}

function isComparableMetric(metric: Metric) {
  return (
    metric.format === "percent" ||
    metric.format === "currency" ||
    metric.format === "distance" ||
    metric.format === "decimal" ||
    ["den_stops", "den_grocery "].includes(metric.key)
  );
}

function metricSignal(metric: Metric, values: ProjectMetricValue) {
  const diff = values.difference;

  if (diff === null) {
    return -Infinity;
  }

  if (metric.format === "currency") {
    const metro = typeof values.metro === "number" ? Math.abs(values.metro) : 0;
    return metro > 0 ? Math.abs(diff) / metro : Math.abs(diff);
  }

  return Math.abs(diff);
}

function directionLabel(metric: Metric, values: ProjectMetricValue) {
  const diff = values.difference;

  if (diff === null || diff === 0) {
    return "In line with the surrounding metro area";
  }

  if (metric.format === "distance") {
    return diff > 0 ? "Farther from nearby resources than the metro benchmark" : "Closer to nearby resources than the metro benchmark";
  }

  if (metric.key === "medinc" || metric.key === "medval") {
    return diff > 0 ? "Higher than the metro benchmark" : "Lower than the metro benchmark";
  }

  return diff > 0 ? "Higher than the metro benchmark" : "Lower than the metro benchmark";
}

function compareMetricValues(
  left: number | string | null,
  right: number | string | null,
  direction: SortDirection,
) {
  const multiplier = direction === "asc" ? 1 : -1;

  if (left === null && right === null) {
    return 0;
  }

  if (left === null) {
    return 1;
  }

  if (right === null) {
    return -1;
  }

  if (typeof left === "number" && typeof right === "number") {
    return (left - right) * multiplier;
  }

  return String(left).localeCompare(String(right)) * multiplier;
}

export function StatsExplorer({
  metrics,
  projects,
  overview,
  selectedProjectId,
  onSelectedProjectChange,
}: Props) {
  const categories = overview.categories;
  const [selectedCategory, setSelectedCategory] = useState(categories[0]?.key ?? "");
  const [internalSelectedProjectId, setInternalSelectedProjectId] = useState(projects[0]?.id ?? "");
  const [selectedProjectCategory, setSelectedProjectCategory] = useState(
    categories[1]?.key ?? categories[0]?.key ?? "",
  );
  const [selectedMetricKey, setSelectedMetricKey] = useState(() =>
    getDefaultMetric(metrics, categories[0]?.key ?? ""),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("difference");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [projectDetailSortKey, setProjectDetailSortKey] = useState<ProjectDetailSortKey>("difference");
  const [projectDetailSortDirection, setProjectDetailSortDirection] = useState<SortDirection>("desc");
  const activeProjectId = selectedProjectId ?? internalSelectedProjectId;

  function handleProjectChange(projectId: string) {
    setInternalSelectedProjectId(projectId);
    onSelectedProjectChange?.(projectId);
  }

  useEffect(() => {
    if (!metrics.some((metric) => metric.key === selectedMetricKey && metric.category === selectedCategory)) {
      setSelectedMetricKey(getDefaultMetric(metrics, selectedCategory));
    }
  }, [metrics, selectedCategory, selectedMetricKey]);

  const metricsForSelectedCategory = useMemo(
    () => metrics.filter((metric) => metric.category === selectedCategory),
    [metrics, selectedCategory],
  );

  const selectedMetric =
    metrics.find((metric) => metric.key === selectedMetricKey) ?? metricsForSelectedCategory[0];

  const allProjectsRows = useMemo(() => {
    if (!selectedMetric) {
      return [];
    }

    const filtered = [...projects]
      .map((project) => ({
        project,
        values: project.metrics[selectedMetric.key],
      }))
      .filter(({ project }) => {
        const haystack =
          `${project.projectName} ${project.city} ${project.state} ${project.metroName}`.toLowerCase();
        return haystack.includes(searchQuery.trim().toLowerCase());
      });

    return filtered.sort((a, b) => {
      switch (sortKey) {
        case "project":
          return a.project.projectName.localeCompare(b.project.projectName) * (sortDirection === "asc" ? 1 : -1);
        case "metro":
          return a.project.metroName.localeCompare(b.project.metroName) * (sortDirection === "asc" ? 1 : -1);
        case "site":
          return compareMetricValues(a.values?.site ?? null, b.values?.site ?? null, sortDirection);
        case "metroValue":
          return compareMetricValues(a.values?.metro ?? null, b.values?.metro ?? null, sortDirection);
        case "difference":
        default:
          return compareMetricValues(a.values?.difference ?? null, b.values?.difference ?? null, sortDirection);
      }
    });
  }, [projects, searchQuery, selectedMetric, sortDirection, sortKey]);

  const selectedProject = projects.find((project) => project.id === activeProjectId) ?? projects[0];

  const projectMetricsForCategory = useMemo(() => {
    if (!selectedProject) {
      return [];
    }

    return metrics
      .filter((metric) => metric.category === selectedProjectCategory)
      .map((metric) => ({
        metric,
        values: selectedProject.metrics[metric.key],
      }))
      .filter((entry) => entry.values)
      .sort((a, b) => {
        switch (projectDetailSortKey) {
          case "metric":
            return a.metric.label.localeCompare(b.metric.label) * (projectDetailSortDirection === "asc" ? 1 : -1);
          case "site":
            return compareMetricValues(a.values.site ?? null, b.values.site ?? null, projectDetailSortDirection);
          case "metro":
            return compareMetricValues(a.values.metro ?? null, b.values.metro ?? null, projectDetailSortDirection);
          case "difference":
          default:
            return compareMetricValues(a.values.difference ?? null, b.values.difference ?? null, projectDetailSortDirection);
        }
      });
  }, [metrics, projectDetailSortDirection, projectDetailSortKey, selectedProject, selectedProjectCategory]);

  const projectTakeaways = useMemo(() => {
    if (!selectedProject) {
      return [];
    }

    return metrics
      .map((metric) => ({
        metric,
        values: selectedProject.metrics[metric.key],
      }))
      .filter((entry): entry is MetricEntry => Boolean(entry.values && entry.values.difference !== null))
      .filter((entry) => isComparableMetric(entry.metric))
      .sort((a, b) => metricSignal(b.metric, b.values) - metricSignal(a.metric, a.values))
      .slice(0, 4);
  }, [metrics, selectedProject]);

  function handleSort(nextSortKey: SortKey) {
    if (sortKey === nextSortKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(nextSortKey);
    setSortDirection(nextSortKey === "project" || nextSortKey === "metro" ? "asc" : "desc");
  }

  function sortIndicator(column: SortKey) {
    if (sortKey !== column) {
      return "↕";
    }

    return sortDirection === "asc" ? "↑" : "↓";
  }

  function handleProjectDetailSort(nextSortKey: ProjectDetailSortKey) {
    if (projectDetailSortKey === nextSortKey) {
      setProjectDetailSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setProjectDetailSortKey(nextSortKey);
    setProjectDetailSortDirection(nextSortKey === "metric" ? "asc" : "desc");
  }

  function projectDetailSortIndicator(column: ProjectDetailSortKey) {
    if (projectDetailSortKey !== column) {
      return "↕";
    }

    return projectDetailSortDirection === "asc" ? "↑" : "↓";
  }

  return (
    <>
      <section id="all-projects" className="section-shell scroll-mt-28">
        <div className="space-y-4">
          {/* <p className="section-kicker">Statistics for All CNI Projects</p> */}
          <h2 className="section-title">Statistics for All CNI Sites</h2>
          <p className="section-copy">
            {/* Select a topic area and variable to compare neighborhood-level conditions
            against the surrounding metro average across all {overview.projectCount} CNI
            implementation grant sites. */}
          </p>
        </div>

        <div className="panel mt-6 p-4 lg:p-5">
          <div className="grid gap-3 lg:grid-cols-12">
            <label className="control-label lg:col-span-3">
              Variable type
              <div className="relative">
                <select
                  className="control-input pr-10"
                  value={selectedCategory}
                  onChange={(event) => setSelectedCategory(event.target.value)}
                >
                  {categories.map((category) => (
                    <option key={category.key} value={category.key}>
                      {category.label}
                    </option>
                  ))}
                </select>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-[var(--text-muted)]"
                >
                  ▼
                </span>
              </div>
            </label>

            <label className="control-label lg:col-span-4">
              Variable name
              <div className="relative">
                <select
                  className="control-input pr-10"
                  value={selectedMetric?.key ?? ""}
                  onChange={(event) => setSelectedMetricKey(event.target.value)}
                >
                  {metricsForSelectedCategory.map((metric) => (
                    <option key={metric.key} value={metric.key}>
                      {metric.label}
                    </option>
                  ))}
                </select>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-[var(--text-muted)]"
                >
                  ▼
                </span>
              </div>
            </label>

            <label className="control-label lg:col-span-3">
              Search projects or metros
              <input
                className="control-input"
                type="search"
                placeholder="Site, city, state, or metro"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </label>

            <div className="flex items-end lg:col-span-2">
              <p className="text-sm font-semibold text-[var(--text-muted)]">
                {allProjectsRows.length} results
              </p>
            </div>
          </div>

          <div className="mt-4 hidden overflow-hidden border border-[var(--border)] lg:block">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-[var(--surface-alt)]">
                <tr className="text-[var(--foreground)]">
                  <th className="px-4 py-3 font-semibold">
                    <button type="button" className="inline-flex items-center gap-2" onClick={() => handleSort("project")}>
                      CNI site <span>{sortIndicator("project")}</span>
                    </button>
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    <button type="button" className="inline-flex items-center gap-2" onClick={() => handleSort("metro")}>
                      Metro area <span>{sortIndicator("metro")}</span>
                    </button>
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    <button type="button" className="inline-flex items-center gap-2" onClick={() => handleSort("site")}>
                      Site value <span>{sortIndicator("site")}</span>
                    </button>
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    <button type="button" className="inline-flex items-center gap-2" onClick={() => handleSort("metroValue")}>
                      Metro value <span>{sortIndicator("metroValue")}</span>
                    </button>
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    <button type="button" className="inline-flex items-center gap-2" onClick={() => handleSort("difference")}>
                      Difference <span>{sortIndicator("difference")}</span>
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="bg-[var(--surface)]">
                {allProjectsRows.map(({ project, values }) => (
                  <tr
                    key={`${selectedMetric?.key}-${project.id}`}
                    className="border-t border-[var(--border)] align-top"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--foreground)]">{project.projectName}</div>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">{project.metroName}</td>
                    <td className="px-4 py-3 font-medium text-[var(--foreground)]">
                      {formatMetricValue(values?.site ?? null, selectedMetric?.format ?? "number")}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">
                      {formatMetricValue(values?.metro ?? null, selectedMetric?.format ?? "number")}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--accent)]">
                      {formatMetricValue(values?.difference ?? null, selectedMetric?.format ?? "number", {
                        signed: true,
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 grid gap-3 lg:hidden">
            {allProjectsRows.map(({ project, values }) => (
              <article key={`${selectedMetric?.key}-${project.id}-mobile`} className="panel-muted p-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold leading-tight">{project.projectName}</h3>
                  </div>
                  <button type="button" className="button-secondary" onClick={() => handleProjectChange(project.id)}>
                    View project
                  </button>
                </div>
                <div className="mt-3 border-t border-[var(--border)] pt-3">
                  <p className="text-sm leading-6 text-[var(--text-muted)]">{project.metroName}</p>
                  <dl className="mt-3 grid gap-2 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-[var(--text-soft)]">CNI site</dt>
                      <dd className="font-semibold text-[var(--foreground)]">
                        {formatMetricValue(values?.site ?? null, selectedMetric?.format ?? "number")}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-[var(--text-soft)]">Metro</dt>
                      <dd className="font-semibold text-[var(--foreground)]">
                        {formatMetricValue(values?.metro ?? null, selectedMetric?.format ?? "number")}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] pt-3">
                      <dt className="text-[var(--text-soft)]">Difference</dt>
                      <dd className="font-semibold text-[var(--accent)]">
                        {formatMetricValue(values?.difference ?? null, selectedMetric?.format ?? "number", {
                          signed: true,
                        })}
                      </dd>
                    </div>
                  </dl>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="by-project" className="section-shell scroll-mt-28 pt-0">
        <div className="space-y-4">
          {/* <p className="section-kicker">Statistics by CNI Project</p> */}
          <h2 className="section-title">Statistics by CNI Site</h2>
          {/* <p className="section-copy">
            Select a project to review grant details, headline neighborhood-versus-metro
            gaps, and category-level comparisons for the indicators in this toolkit.
          </p> */}
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          <div className="flex lg:col-span-4">
            <aside className="panel flex h-full w-full flex-col p-6">
              <label className="control-label">
                Select CNI project
                <div className="relative">
                  <select
                    className="control-input pr-10"
                    value={selectedProject?.id ?? ""}
                    onChange={(event) => handleProjectChange(event.target.value)}
                  >
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.projectName} ({project.city}, {project.state})
                      </option>
                    ))}
                  </select>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-[var(--text-muted)]"
                  >
                    ▼
                  </span>
                </div>
              </label>

              {selectedProject ? (
                <>
                  <div className="space-y-2">
                    <h3 className="mt-10 text-3xl font-bold leading-tight">{selectedProject.projectName}</h3>
                    <p className="text-sm leading-6 text-[var(--text-muted)]">
                      {selectedProject.city}, {selectedProject.state} · {selectedProject.metroName}
                    </p>
                  </div>

                  <dl className="mt-8 grid gap-4 text-sm">
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-[var(--text-soft)]">Grant year</dt>
                      <dd className="font-semibold text-[var(--foreground)]">{selectedProject.grantYear}</dd>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-[var(--text-soft)]">Grant type</dt>
                      <dd className="text-right font-semibold text-[var(--foreground)]">{selectedProject.grantType}</dd>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-[var(--text-soft)]">Grant amount</dt>
                      <dd className="font-semibold text-[var(--foreground)]">
                        {formatMetricValue(selectedProject.grantAmount, "currency")}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-[var(--text-soft)]">Housing type</dt>
                      <dd className="text-right font-semibold text-[var(--foreground)]">
                        {selectedProject.housingType}
                      </dd>
                    </div>
                  </dl>
                </>
              ) : null}
            </aside>
          </div>

          <div className="space-y-6 lg:col-span-8">
            <section className="panel p-6 lg:p-8">
              <div className="flex flex-col gap-2">
                {/* <p className="section-kicker">Key Takeaways</p> */}
                <h3 className="text-3xl font-bold leading-tight">Biggest Differences with the Metro Area

</h3>
                {/* <p className="text-sm leading-7 text-[var(--text-muted)]">
                  These cards prioritize interpretable rates, distances, pollution measures,
                  and income-style indicators.
                </p> */}
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {projectTakeaways.map(({ metric, values }) => (
                  <article key={metric.key} className="panel-muted p-4">
                    <div className="flex items-start justify-between gap-4">
                      <h4 className="text-lg font-bold leading-tight">{metric.label}</h4>
                    </div>
                    <p className="mt-3 text-sm leading-6 text-[var(--text-muted)]">
                      {directionLabel(metric, values)}
                    </p>
                    <dl className="mt-4 grid grid-cols-3 gap-4 text-sm">
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">
                          CNI site
                        </dt>
                        <dd className="mt-1 font-semibold text-[var(--foreground)]">
                          {formatMetricValue(values.site, metric.format)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">
                          Metro
                        </dt>
                        <dd className="mt-1 font-semibold text-[var(--foreground)]">
                          {formatMetricValue(values.metro, metric.format)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">
                          Difference
                        </dt>
                        <dd className="mt-1 font-semibold text-[var(--accent)]">
                          {formatMetricValue(values.difference, metric.format, { signed: true })}
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            </section>
          </div>

          <div className="lg:col-span-12">
            <section className="panel p-6 lg:p-8">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="space-y-2">
                  {/* <p className="section-kicker">   </p> */}
                  <h3 className="text-3xl font-bold leading-tight">  Compare this Site with its Metro Area </h3>
                  <p className="text-sm leading-7 text-[var(--text-muted)]">
                    {/* Switch between categories to inspect the broader indicator set for this neighborhood. */}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {categories.map((category) => (
                    <button
                      key={category.key}
                      type="button"
                      className="chip-button"
                      data-active={selectedProjectCategory === category.key ? "true" : "false"}
                      onClick={() => setSelectedProjectCategory(category.key)}
                    >
                      {category.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6 overflow-hidden border border-[var(--border)]">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-[var(--surface-alt)]">
                    <tr>
                      <th className="px-6 py-4 font-semibold text-[var(--foreground)]">
                        <button type="button" className="inline-flex items-center gap-2" onClick={() => handleProjectDetailSort("metric")}>
                          Metric <span>{projectDetailSortIndicator("metric")}</span>
                        </button>
                      </th>
                      <th className="px-6 py-4 font-semibold text-[var(--foreground)]">
                        <button type="button" className="inline-flex items-center gap-2" onClick={() => handleProjectDetailSort("site")}>
                          CNI site <span>{projectDetailSortIndicator("site")}</span>
                        </button>
                      </th>
                      <th className="px-6 py-4 font-semibold text-[var(--foreground)]">
                        <button type="button" className="inline-flex items-center gap-2" onClick={() => handleProjectDetailSort("metro")}>
                          Metro <span>{projectDetailSortIndicator("metro")}</span>
                        </button>
                      </th>
                      <th className="px-6 py-4 font-semibold text-[var(--foreground)]">
                        <button type="button" className="inline-flex items-center gap-2" onClick={() => handleProjectDetailSort("difference")}>
                          Difference <span>{projectDetailSortIndicator("difference")}</span>
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-[var(--surface)]">
                    {projectMetricsForCategory.slice(0, 12).map(({ metric, values }) => (
                      <tr key={`${selectedProject?.id}-${metric.key}`} className="border-t border-[var(--border)] align-top">
                        <td className="px-6 py-4">
                          <div className="font-semibold text-[var(--foreground)]">{metric.label}</div>
                        </td>
                        <td className="px-6 py-4 text-[var(--foreground)]">
                          {formatMetricValue(values.site, metric.format)}
                        </td>
                        <td className="px-6 py-4 text-[var(--text-muted)]">
                          {formatMetricValue(values.metro, metric.format)}
                        </td>
                        <td className="px-6 py-4 font-semibold text-[var(--accent)]">
                          {formatMetricValue(values.difference, metric.format, { signed: true })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      </section>
    </>
  );
}
