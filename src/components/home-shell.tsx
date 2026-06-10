"use client";

import { useEffect, useMemo, useState } from "react";

import { HeroMap } from "@/components/hero-map";
import { StatsExplorer } from "@/components/stats-explorer";
import type { Metric, Overview, Project } from "@/lib/data-types";

type Props = {
  metrics: Metric[];
  overview: Overview;
  projects: Project[];
};

const NAV_ITEMS = [
  { href: "#all-projects", label: "Statistics for All CNI Sites" },
  { href: "#by-project", label: "Statistics by CNI Sites" },
  { href: "#acknowledgements", label: "Acknowledgements" },
];

export function HomeShell({ metrics, overview, projects }: Props) {
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? "");
  const [activeHref, setActiveHref] = useState("#all-projects");
  const dataSources = useMemo(
    () =>
      [...new Set(metrics.map((metric) => metric.source).filter((source): source is string => Boolean(source)))]
        .sort((a, b) => a.localeCompare(b)),
    [metrics],
  );

  useEffect(() => {
    function syncFromHash() {
      const nextHash = window.location.hash || "#all-projects";
      setActiveHref(nextHash);
    }

    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);

    return () => {
      window.removeEventListener("hashchange", syncFromHash);
    };
  }, []);

  useEffect(() => {
    const sections = NAV_ITEMS
      .map((item) => {
        const id = item.href.replace("#", "");
        return document.getElementById(id);
      })
      .filter((section): section is HTMLElement => Boolean(section));

    if (!sections.length) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => right.intersectionRatio - left.intersectionRatio);

        if (!visibleEntries.length) {
          return;
        }

        const nextId = visibleEntries[0]?.target.id;

        if (nextId) {
          setActiveHref(`#${nextId}`);
        }
      },
      {
        root: null,
        rootMargin: "-22% 0px -52% 0px",
        threshold: [0.15, 0.3, 0.45, 0.6],
      },
    );

    sections.forEach((section) => observer.observe(section));

    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <main className="min-h-screen pb-20">
      <section className="bg-[var(--hero-panel)]">
        <div className="section-shell pt-12 lg:pt-16">
          <HeroMap
            projects={projects}
            selectedProjectId={selectedProjectId}
            onSelectProject={setSelectedProjectId}
          />
        </div>
      </section>

      <nav className="sticky top-0 z-20 border-y border-[var(--border)] bg-[rgba(230,232,232,0.94)] shadow-[0_10px_28px_rgba(17,17,17,0.08)] backdrop-blur">
        <div className="page-shell flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--foreground)]">Go To:</span>

          </div>
          <div className="flex flex-wrap gap-2">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                className="chip-button"
                data-active={activeHref === item.href ? "true" : "false"}
                href={item.href}
                onClick={() => setActiveHref(item.href)}
                aria-current={activeHref === item.href ? "page" : undefined}
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </nav>

      <StatsExplorer
        metrics={metrics}
        projects={projects}
        overview={overview}
        selectedProjectId={selectedProjectId}
        onSelectedProjectChange={setSelectedProjectId}
      />

      <section id="acknowledgements" className="section-shell scroll-mt-28 pt-0">
        <div className="space-y-4">
          <h2 className="section-title">Acknowledgements</h2>
        </div>

        <div className="panel mt-6 p-8 lg:p-10">
          <p className="section-copy">
            This work was supported by the Ignite Interdisciplinary Grants at Washington University in St. Louis, the National Institute of Diabetes and Digestive and Kidney Diseases (P30DK092950), and the Foundation for Barnes-Jewish Hospital.
        

          </p>

          <div className="mt-8">
            <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--foreground)]">
              Data Sources
            </h3>

            <div className="mt-4 grid gap-3">
              {dataSources.map((source) => (
                <div
                  key={source}
                  className="border-b border-[var(--border)] pb-3 text-sm leading-6 text-[var(--text-muted)] last:border-b-0 last:pb-0"
                >
                  {source}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
